# SYSTEM ARCHITECTURE

> Tài liệu Giai đoạn 1. Liên quan: [DATABASE_DESIGN](./DATABASE_DESIGN.md) · [API_DOCUMENTATION](./API_DOCUMENTATION.md) · [RBAC_DESIGN](./RBAC_DESIGN.md)

## 1. Tổng quan

```mermaid
flowchart LR
  subgraph Client
    B[Trình duyệt<br/>người dùng / admin]
    BOT[Bot tìm kiếm]
  end

  subgraph Web["apps/web – Next.js 16"]
    PX[proxy.ts<br/>kiểm tra phiên lạc quan]
    RSC[Server Components<br/>trang public, use cache]
    CC[Client Components<br/>TanStack Query, admin]
  end

  subgraph API["apps/api – NestJS 12  /api/v1"]
    MW[Request ID · Logger · Helmet · CORS · Throttler]
    G[JwtAuthGuard → PermissionsGuard]
    M[Modules domain<br/>controller → service → repository]
    J[Scheduler<br/>flush lượt xem, hẹn giờ xuất bản]
  end

  PG[(PostgreSQL 17<br/>unaccent, pg_trgm)]
  R[(Redis 7)]
  FS[[StorageService<br/>local → S3]]

  B --> PX --> RSC
  B --> CC
  BOT --> RSC
  RSC -- fetch server-side --> MW
  CC -- fetch + cookie refresh --> MW
  MW --> G --> M
  M --> PG
  M --> R
  M --> FS
  J --> PG
  J --> R
```

- **Một app Next.js** chứa cả public (SSR/ISR cho SEO) và admin (route group `/admin`, client-heavy).
- **API là nguồn sự thật duy nhất** về dữ liệu và quyền. Web không truy cập DB trực tiếp.
- **`packages/shared`** chứa Zod schema, enum, hằng số permission, type response. FE và BE import cùng một nguồn, tránh lệch hợp đồng.

## 2. Backend (apps/api)

### 2.1 Phân lớp

```
Controller  – nhận HTTP, validate (Zod pipe), gắn @RequirePermissions, map response
Service     – nghiệp vụ, transaction, kiểm tra luật (workflow, chống nâng quyền), audit
Repository  – truy vấn Drizzle, không chứa nghiệp vụ
```

Quy tắc: controller không gọi repository trực tiếp; service không phụ thuộc vào `Request`; mọi thao tác ghi nhiều bảng chạy trong **một transaction**.

### 2.2 Module

| Module          | Trách nhiệm                                                               | GĐ               |
| --------------- | ------------------------------------------------------------------------- | ---------------- |
| `config`        | Đọc + validate env khi khởi động (Zod)                                    | INIT/2           |
| `database`      | Drizzle client, transaction helper, migration runner                      | 2                |
| `redis`         | Kết nối Redis dùng chung                                                  | 2                |
| `health`        | Liveness + readiness (DB, Redis)                                          | INIT/2           |
| `common`        | Exception filter, phân trang, request id, decorators, sanitize HTML, slug | 2                |
| `storage`       | `StorageService` interface + `LocalStorageService`                        | 2                |
| `media`         | Upload, kiểm tra magic bytes, resize/WebP, bảng `media_files`             | 2                |
| `categories`    | Danh mục sản phẩm (cây)                                                   | 2                |
| `manufacturers` | Nhà sản xuất                                                              | 2                |
| `ingredients`   | Hoạt chất                                                                 | 2                |
| `diseases`      | Bệnh lý                                                                   | 2                |
| `products`      | Sản phẩm, facts, ảnh, quan hệ, tham khảo                                  | 2                |
| `lookups`       | Dạng bào chế, đường dùng, quốc gia                                        | 2                |
| `articles`      | Bài viết, chuyên mục bài viết                                             | 2                |
| `data-sources`  | Nguồn dữ liệu                                                             | 2                |
| `favorites`     | Yêu thích của user                                                        | 2 (API) / 4 (UI) |
| `users`         | Người dùng, hồ sơ                                                         | 2                |
| `auth`          | Đăng ký, đăng nhập, token, mật khẩu                                       | 3                |
| `rbac`          | Role, permission, guard, luật gán role                                    | 3                |
| `workflow`      | Revision, gửi duyệt, duyệt/từ chối, xuất bản                              | 3                |
| `audit`         | Ghi + tra cứu audit log                                                   | 3                |
| `mail`          | `MailService` interface; dev: log ra console                              | 3                |
| `search`        | Tìm kiếm, gợi ý, facet, `search_logs`                                     | 5                |
| `import`        | Pipeline import CSV/JSON/Excel (CLI + API)                                | 5/6              |
| `analytics`     | Lượt xem (Redis → DB), thống kê dashboard                                 | 4/6              |
| `contact`       | Form liên hệ                                                              | 4                |
| `seo`           | Dữ liệu sitemap, slug redirect                                            | 7                |

### 2.3 Quyết định công nghệ BE

| Quyết định    | Lựa chọn                                                                                                             | Lý do                                                                                                                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ORM           | **Drizzle ORM + drizzle-kit**                                                                                        | SQL-first: hỗ trợ tốt generated column, index GIN `gin_trgm_ops`, hàm SQL tùy biến, truy vấn search phức tạp mà vẫn có type. Nhẹ, ESM-native, có module chính thức `@nestjs/drizzle`. Prisma phải sửa tay migration cho trigram/generated column và dùng raw SQL cho search; TypeORM có decorator nặng, type yếu hơn. |
| Migration     | drizzle-kit generate → file SQL commit vào repo; migration tùy biến (extension, function, trigger) viết tay dạng SQL | Kiểm soát được SQL thật, chạy lại từ đầu trên DB trống                                                                                                                                                                                                                                                                |
| Validate      | Zod (schema ở `@yduoc/shared`) + `StandardSchemaValidationPipe`                                                      | Cùng schema FE/BE                                                                                                                                                                                                                                                                                                     |
| Swagger       | `@nestjs/swagger`, schema sinh từ Zod (`z.toJSONSchema`)                                                             | Tránh khai báo DTO hai lần                                                                                                                                                                                                                                                                                            |
| Hash mật khẩu | Argon2id (`argon2`)                                                                                                  | Khuyến nghị OWASP                                                                                                                                                                                                                                                                                                     |
| Logging       | `nestjs-pino` (JSON log, request id, redact header nhạy cảm)                                                         |                                                                                                                                                                                                                                                                                                                       |
| Rate limit    | `@nestjs/throttler` + Redis storage                                                                                  | Dùng chung giữa nhiều instance                                                                                                                                                                                                                                                                                        |
| Cache         | Redis (`ioredis`) qua `CacheService` mỏng                                                                            |                                                                                                                                                                                                                                                                                                                       |
| Lịch          | `@nestjs/schedule`                                                                                                   | Flush lượt xem, xuất bản hẹn giờ, dọn token hết hạn                                                                                                                                                                                                                                                                   |
| Ảnh           | `sharp`                                                                                                              | Re-encode loại bỏ payload ẩn, tạo nhiều kích thước                                                                                                                                                                                                                                                                    |
| Excel         | `exceljs` (stream)                                                                                                   |                                                                                                                                                                                                                                                                                                                       |

> Các module first-party mới của Nest 12 (`@nestjs/authorization`, `@nestjs/authentication`, `@nestjs/storage`, `@nestjs/mail`) sẽ được **đánh giá đầu GĐ2/GĐ3** bằng tài liệu chính thức. Nếu phù hợp thì dùng làm phần cài đặt, còn interface nghiệp vụ trong tài liệu này giữ nguyên.

### 2.4 Pipeline xử lý request

```
Request
 → RequestIdMiddleware (x-request-id, sinh nếu thiếu)
 → pino-http logger
 → helmet, CORS (CORS_ORIGINS), cookie-parser, body limit (1 MB JSON, upload riêng)
 → ThrottlerGuard (global, nới cho GET public, siết cho auth)
 → JwtAuthGuard (đọc Bearer; endpoint @Public() cho phép ẩn danh; nếu có token thì gắn user)
 → PermissionsGuard (@RequirePermissions; endpoint admin/ghi thiếu metadata → deny)
 → ZodValidationPipe
 → Controller → Service → Repository
 → ResponseInterceptor (không bọc lại response đã chuẩn hóa)
 → AllExceptionsFilter → { error: { code, message, details, requestId } }
```

## 3. Frontend (apps/web)

### 3.1 Route

| Nhóm        | Route                                                                                                                                                                                                                                                        | Render                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `(public)`  | `/`, `/tra-cuu`, `/danh-muc`, `/danh-muc/[slug]`, `/san-pham/[slug]`, `/hoat-chat`, `/hoat-chat/[slug]`, `/benh-ly`, `/benh-ly/[slug]`, `/kien-thuc`, `/kien-thuc/[categorySlug]`, `/bai-viet/[slug]`, `/gioi-thieu`, `/lien-he`                             | Server Components, `use cache` + `cacheTag`, phần động stream trong `<Suspense>` |
| `(auth)`    | `/dang-nhap`, `/dang-ky`, `/quen-mat-khau`, `/dat-lai-mat-khau`                                                                                                                                                                                              | Client form                                                                      |
| `(account)` | `/tai-khoan/ho-so`, `/tai-khoan/yeu-thich`                                                                                                                                                                                                                   | Client, cần đăng nhập                                                            |
| `admin`     | `/admin`, `/admin/san-pham`, `/admin/san-pham/[id]`, `/admin/kiem-duyet`, `/admin/danh-muc`, `/admin/nha-san-xuat`, `/admin/hoat-chat`, `/admin/benh-ly`, `/admin/nguon-du-lieu`, `/admin/bai-viet`, `/admin/nguoi-dung`, `/admin/vai-tro`, `/admin/nhat-ky` | Client (TanStack Query), không index                                             |
| Hệ thống    | `not-found.tsx`, `error.tsx`, `global-error.tsx`, `forbidden.tsx`, `unauthorized.tsx`, `sitemap.ts`, `robots.ts`                                                                                                                                             |                                                                                  |

Slug public là **tiếng Việt không dấu**, dạng `kebab-case` (ví dụ `/san-pham/mau-vien-nen-a-500`).

### 3.2 Thư mục

```
apps/web/src
├─ app/
│  ├─ (public)/ …            trang public + layout header/footer
│  ├─ (auth)/ …
│  ├─ (account)/tai-khoan/ …
│  ├─ admin/ …               layout sidebar/topbar
│  ├─ sitemap.ts, robots.ts, not-found.tsx, error.tsx, forbidden.tsx, unauthorized.tsx
│  └─ layout.tsx             font, ThemeProvider, QueryProvider, AuthProvider, Toaster
├─ proxy.ts                  chặn /admin, /tai-khoan khi không có refresh cookie (kiểm tra lạc quan)
├─ components/
│  ├─ ui/                    shadcn/ui primitives (Button, Input, Dialog…)
│  ├─ common/                EmptyState, ErrorState, Pagination, Breadcrumb, Skeletons…
│  ├─ medical/               VerificationBadge, MedicalDisclaimer, SourceCitation, FactSection, SampleDataBanner
│  ├─ product/, article/, search/, layout/
│  └─ admin/                 DataTable, ImageUploader, RichTextEditor, ConfirmDialog, StatusBadge…
├─ features/<domain>/        api.ts (hàm gọi API), queries.ts (TanStack Query hooks), schemas re-export
├─ lib/
│  ├─ api-client.ts          fetch wrapper: base URL, credentials, tự refresh khi 401 (hàng đợi)
│  ├─ server-api.ts          fetch phía server cho RSC (cache tags)
│  ├─ auth/                  AuthProvider, useAuth, usePermission, <Can>
│  ├─ env.ts, utils.ts, format.ts
└─ styles/                   tokens (CSS variables)
```

### 3.3 Chiến lược dữ liệu FE

- **Public**: Server Components gọi API qua `server-api.ts`, được cache bằng `'use cache'` + `cacheTag('product:<id>')`, `cacheLife` theo loại trang. Khi admin xuất bản hoặc sửa, API gọi webhook nội bộ `POST /api/revalidate` (Route Handler của web, bảo vệ bằng `REVALIDATE_SECRET`) → `revalidateTag`.
- **Tương tác client** (yêu thích, gợi ý tìm kiếm, admin): TanStack Query, optimistic update cho yêu thích.
- **Auth FE**: access token giữ **trong bộ nhớ** (không localStorage); refresh token ở cookie `httpOnly`. Khi tải trang, `AuthProvider` gọi `/auth/refresh` để lấy access token rồi `/auth/me`.
- **`proxy.ts`** chỉ kiểm tra lạc quan (có cookie refresh hay không) để redirect sớm; **quyền thật luôn do API quyết định**, và trang admin dùng `forbidden()` khi `/auth/me` không có permission cần thiết.

## 4. Luồng chính

### 4.1 Tìm kiếm

```mermaid
sequenceDiagram
  actor U as Người dùng
  participant W as Web /tra-cuu
  participant A as API /search
  participant R as Redis
  participant P as Postgres
  U->>W: gõ "thuoc ha sot"
  W->>A: GET /search/suggest?q=thuoc ha sot (debounce 250ms)
  A->>R: GET suggest:<q_norm>
  alt cache hit
    R-->>A: gợi ý
  else miss
    A->>P: trigram trên name_norm (products, ingredients, diseases, manufacturers)
    P-->>A: ≤ 8 kết quả
    A->>R: SET TTL 5 phút
  end
  A-->>W: gợi ý nhóm theo loại
  U->>W: Enter
  W->>W: cập nhật URL ?q=&filters=&sort=&page=
  W->>A: GET /search/products?q=...&filters
  A->>P: CTE: lọc + xếp hạng + facet count
  A->>P: INSERT search_logs (bất đồng bộ, không chặn response)
  A-->>W: { data, meta, facets }
```

### 4.2 Xem chi tiết sản phẩm

1. RSC `/san-pham/[slug]` gọi `GET /products/{slug}` (cache tag `product:<id>`).
2. API chỉ trả sản phẩm `PUBLISHED`, chưa xóa mềm; trả các fact `PUBLISHED`, kèm nguồn và trạng thái xác minh.
3. Slug cũ → API trả `301`-hint `{ redirectTo }` → web `permanentRedirect()`.
4. Client gửi `POST /analytics/views` (beacon, không chặn render) → Redis đếm, chống trùng theo visitor hash/ngày.
5. Trang hiển thị: header, 10 tab, disclaimer, banner `[MẪU]` nếu `isSample`, sản phẩm liên quan.

### 4.3 Đăng nhập / refresh

```mermaid
sequenceDiagram
  participant W as Web
  participant A as API
  participant R as Redis
  participant P as Postgres
  W->>A: POST /auth/login {email, password}
  A->>R: kiểm tra khóa tạm (ip, email)
  A->>P: tìm user, verify Argon2id, kiểm tra status ACTIVE
  alt sai
    A->>R: INCR đếm sai
    A->>P: audit LOGIN_FAILED
    A-->>W: 401 INVALID_CREDENTIALS (thông báo chung)
  else đúng
    A->>P: INSERT refresh_tokens (hash, family_id)
    A->>P: audit LOGIN
    A-->>W: { accessToken, expiresIn } + Set-Cookie refresh (httpOnly, Secure, SameSite=Lax, Path=/api/v1/auth)
  end
  Note over W,A: access token hết hạn → 401
  W->>A: POST /auth/refresh (cookie)
  A->>P: tìm token theo hash
  alt token đã bị dùng (revoked/replaced)
    A->>P: thu hồi cả family, audit TOKEN_REUSE
    A-->>W: 401, xóa cookie
  else hợp lệ
    A->>P: đánh dấu cũ replaced, tạo token mới cùng family
    A-->>W: access token mới + cookie mới
  end
```

Access token chứa `sub`, `sid` (family id), `tv` (token version). Khi khóa tài khoản hoặc đổi mật khẩu: tăng `users.token_version` + thu hồi mọi refresh token → token cũ bị từ chối. Guard kiểm tra `tv` qua cache Redis `user:tv:<id>` (TTL ngắn).

### 4.4 Tạo sản phẩm → gửi duyệt → xuất bản

```mermaid
stateDiagram-v2
  [*] --> DRAFT: EDITOR tạo (product:create)
  DRAFT --> DRAFT: sửa (product:update)
  DRAFT --> PENDING_REVIEW: gửi duyệt (product:submit)
  PENDING_REVIEW --> PUBLISHED: duyệt (product:verify + product:publish)
  PENDING_REVIEW --> REJECTED: từ chối kèm lý do (product:verify)
  REJECTED --> DRAFT: sửa lại
  PUBLISHED --> ARCHIVED: ẩn (product:publish)
  ARCHIVED --> PUBLISHED: hiện lại (product:publish)
```

- Mỗi lần **gửi duyệt** tạo một `content_revisions` (snapshot JSON đầy đủ + diff so với bản đã xuất bản gần nhất).
- **Sửa sản phẩm đang PUBLISHED**: không ghi đè bản public. Thay đổi được lưu thành revision `PENDING_REVIEW`, bản public giữ nguyên tới khi PHARMACIST duyệt, lúc đó revision được áp dụng trong một transaction.
- Khi duyệt: ghi `verified_by`, `verified_at`, cập nhật `verification_status` cho product và các fact được duyệt; ghi audit `PUBLISH`; gọi revalidate cache web.
- Chi tiết luật ở [RBAC_DESIGN §5](./RBAC_DESIGN.md#5-quy-trình-duyệt-nội-dung).

## 5. Chiến lược cache

| Lớp                 | Nội dung                                                                              | TTL / Invalidation                                              |
| ------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Next.js `use cache` | Trang/fragment public (chi tiết, danh mục, trang chủ)                                 | `cacheLife('hours')`; `revalidateTag` khi admin xuất bản/sửa/ẩn |
| HTTP                | `GET` public của API: `Cache-Control: public, max-age=60, stale-while-revalidate=300` | Không cache endpoint có `Authorization`                         |
| Redis               | Gợi ý tìm kiếm `suggest:<q>`                                                          | 5 phút; xóa theo prefix khi xuất bản                            |
| Redis               | Facet/cây danh mục `catalog:tree`                                                     | 10 phút; xóa khi đổi danh mục                                   |
| Redis               | `user:auth:<id>` (roles, permissions, token_version), `login:fail:*`, `rl:auth:*`     | 60 giây; xóa khi đổi role/khóa                                  |
| Redis               | Đếm lượt xem `views:<type>:<id>:<date>`, chống trùng `seen:<hash>:<type>:<id>`        | Flush mỗi 5 phút vào `page_view_daily`                          |
| Redis               | Khóa đăng nhập sai `login:fail:<ip>`, `login:fail:<email>`                            | 15 phút                                                         |

Nguyên tắc: **dữ liệu có quyền (admin) không bao giờ được cache dùng chung**.

## 6. Lưu file

```ts
interface StorageService {
  put(key: string, body: Buffer | Readable, opts: { contentType: string }): Promise<void>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}
```

- `LocalStorageService`: lưu vào `UPLOAD_DIR` (mặc định `apps/api/uploads`), phục vụ qua `GET /media/*` với `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` chỉ cho ảnh.
- Key: `images/<yyyy>/<mm>/<uuid>-<variant>.webp`. Không dùng tên gốc của người upload.
- Biến thể: `thumb` (200px), `md` (600px), `lg` (1200px), đều là WebP; giữ bản gốc đã re-encode.
- Đổi sang S3: thêm `S3StorageService` + biến env `STORAGE_DRIVER=s3`, không sửa nghiệp vụ.

## 7. Xử lý lỗi

- Mọi lỗi trả về format chuẩn (xem [API_DOCUMENTATION §3](./API_DOCUMENTATION.md#3-format-lỗi-chuẩn)).
- Lớp lỗi nghiệp vụ: `AppException(code, httpStatus, message, details?)`. Lỗi Zod được map sang `VALIDATION_ERROR` với `details` theo field. Lỗi Postgres unique (`23505`) map sang `CONFLICT`, FK (`23503`) map sang `REFERENCE_CONFLICT`.
- Lỗi không lường trước: trả `INTERNAL_ERROR` (không lộ stack), log `error` kèm `requestId`.
- FE: `ApiError` class; error boundary theo segment; toast cho thao tác admin; form map `details` vào lỗi từng field.

## 8. Logging và quan sát

- Log JSON (pino), field: `time`, `level`, `requestId`, `userId`, `method`, `url`, `status`, `durationMs`.
- **Redact**: `authorization`, `cookie`, `password`, `token`, `refreshToken`.
- Không log nội dung tìm kiếm kèm định danh người dùng.
- Audit log (nghiệp vụ) **tách biệt** với log kỹ thuật, lưu trong DB.
- Health: `/api/v1/health` (liveness), `/api/v1/health/ready` (kiểm tra DB, Redis).

## 9. Bảo mật (tóm tắt)

| Mối đe dọa      | Biện pháp                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQL injection   | Drizzle tham số hóa; raw SQL chỉ dùng `sql` template có tham số; whitelist cột sort                                                                             |
| XSS             | Sanitize rich text khi lưu (`sanitize-html` whitelist); React escape mặc định; CSP (GĐ7)                                                                        |
| CSRF            | Refresh cookie `SameSite=Lax`, `Path=/api/v1/auth`; endpoint refresh/logout yêu cầu header `X-Requested-With`; API ghi dùng Bearer token (không dựa vào cookie) |
| Brute-force     | Throttler + khóa tạm theo IP và email (Redis)                                                                                                                   |
| Leo thang quyền | Guard deny-by-default, luật `level`, test ma trận                                                                                                               |
| IDOR            | Endpoint `/me/*` luôn lấy `userId` từ token, không nhận từ client                                                                                               |
| Upload          | Magic bytes, whitelist jpg/png/webp, ≤ 5 MB, re-encode, tên ngẫu nhiên                                                                                          |
| Header          | `helmet`: HSTS (prod), `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`                                                                                   |
| Bí mật          | Chỉ qua env; `.env` không commit; secret JWT ≥ 32 byte, kiểm tra khi khởi động                                                                                  |

## 10. Cấu trúc thư mục chi tiết (backend)

```
apps/api/
├─ drizzle.config.ts
├─ src/
│  ├─ main.ts, setup-app.ts, app.module.ts
│  ├─ config/                 env schema (Zod)
│  ├─ database/
│  │  ├─ schema/              *.ts – định nghĩa bảng Drizzle (theo domain)
│  │  ├─ migrations/          SQL do drizzle-kit sinh + SQL viết tay
│  │  ├─ seed/                seed.ts, data/*.ts (chỉ dữ liệu [MẪU])
│  │  └─ database.module.ts
│  ├─ common/
│  │  ├─ decorators/          @Public, @RequirePermissions, @CurrentUser
│  │  ├─ filters/             all-exceptions.filter.ts
│  │  ├─ pipes/, interceptors/, errors/ (AppException, error codes)
│  │  └─ utils/               pagination, slugify-vi, normalize-vi, sanitize-html
│  ├─ modules/
│  │  └─ products/
│  │     ├─ products.module.ts
│  │     ├─ products.public.controller.ts   /products
│  │     ├─ products.admin.controller.ts    /admin/products
│  │     ├─ products.service.ts
│  │     ├─ products.repository.ts
│  │     └─ *.spec.ts
│  │  … (categories, manufacturers, ingredients, diseases, articles, media, …)
│  └─ cli/                    import.ts, benchmark-seed.ts
└─ test/                      e2e + integration (Testcontainers)

packages/shared/src/
├─ api.ts                     API_PREFIX, Paginated<T>, ApiErrorBody
├─ enums.ts                   ContentStatus, VerificationStatus, ProductType, FactType…
├─ permissions.ts             PERMISSIONS, ROLE_DEFAULTS
├─ schemas/                   zod: product, article, auth, search, …
└─ vi.ts                      normalizeVi(), slugifyVi() (dùng chung FE/BE)
```

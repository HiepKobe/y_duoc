# API DOCUMENTATION – `/api/v1`

> Tài liệu Giai đoạn 1 (hợp đồng API), cập nhật GĐ2 ở §0. Swagger sinh tự động tại `/api/docs` là bản chi tiết; tài liệu này là thiết kế gốc và được cập nhật khi có sai khác (DoD GĐ2).
> Quyền: xem [RBAC_DESIGN](./RBAC_DESIGN.md). Ký hiệu cột **Quyền**: `Public` = không cần đăng nhập; `Auth` = cần đăng nhập, không cần permission riêng; còn lại là permission.

## 0. Trạng thái triển khai (cập nhật GĐ3)

Đã có (Swagger `/api/docs`): health, lookups, categories, manufacturers, ingredients, diseases, products, articles, article-categories, home (public); **auth** (§5); CRUD admin cho mọi nội dung; **`submit`/`withdraw` + hàng đợi duyệt `/admin/reviews`** (§9.2); users (tạo/mời, sửa, khóa/mở khóa, gán role, xóa, activity), **roles/permissions** (§9.6), audit-logs; `/me/profile`, `/me/favorites`. Danh sách đầy đủ endpoint ghi + quyền: [`ENDPOINT_PERMISSIONS.md`](ENDPOINT_PERMISSIONS.md) (sinh tự động bởi test RB-02).

Chưa làm (theo ROADMAP): `/search/*` và `/analytics/views` (GĐ5), `/contact`, import/export, dashboard (GĐ6), rate limit chung (TD-7), gửi email thật (TD-10).

Sai khác so với thiết kế bên dưới:

| Mục                                        | Thiết kế                                    | Thực tế                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sửa nội dung `PUBLISHED`                   | `202 { revisionId }`                        | Đúng thiết kế; nhiều lần sửa gộp vào **một** revision chờ duyệt. Sửa bản `ARCHIVED` → quay về `DRAFT`; đang `PENDING_REVIEW` → 409 (ASSUMPTIONS P-31) |
| `POST …/restore\|unpublish\|republish`     | –                                           | Trả `200 { data }` (P-26)                                                                                                                             |
| `POST /admin/reviews/{id}/approve`         | `productVerification`, `scheduledAt`        | Field `verification` (`VERIFIED`/`REFERENCE`/`PENDING`, mặc định `PENDING`), `facts`, `ingredients`, `diseases`; không có `scheduledAt` (P-33)        |
| `POST /admin/reviews/{id}/approve\|reject` | –                                           | Người gửi / người đóng góp vào revision → 403 (four-eyes, P-32)                                                                                       |
| `POST /auth/refresh`, `/auth/logout`       | cookie                                      | Bắt buộc thêm header `X-Requested-With` (403 nếu thiếu); cookie phụ `yd_session=1` (P-36, P-37)                                                       |
| `POST /auth/register`                      | –                                           | Email trùng → 409 (P-41)                                                                                                                              |
| `POST /auth/change-password`               | –                                           | Trả `200 { data: AccessTokenResponse }` (giữ phiên hiện tại, thu hồi phiên khác)                                                                      |
| Đăng nhập sai nhiều lần                    | –                                           | 429 `TOO_MANY_LOGIN_ATTEMPTS` + header `Retry-After` (P-39)                                                                                           |
| Upload media                               | field `files[]`                             | field multipart tên `files` (lặp lại cho nhiều file); ảnh trùng nội dung trả lại bản ghi cũ (P-24)                                                    |
| `GET /products/{slug}`                     | –                                           | Thêm `shortDescription`; `ingredients[].ingredient.linkable`, `diseases[].disease.linkable` (P-28)                                                    |
| `GET /diseases/{slug}/products`            | –                                           | Mỗi phần tử thêm `relationType` và `relationProvenance`                                                                                               |
| `GET /home`                                | –                                           | `{ featuredCategories, mostViewedProducts, recentlyUpdatedProducts, latestArticles }`                                                                 |
| `GET /admin/{products\|…}/{id}`            | kèm revision chờ duyệt                      | Kèm dữ liệu con và `pendingRevision` (`{ id, revisionNo, status, submittedBy, submittedAt }` hoặc `null`)                                             |
| `POST /admin/users`                        | `{ email, fullName, password?, roleCodes }` | Đúng thiết kế; không có `password` → gửi email mời (P-42)                                                                                             |

## 1. Quy ước chung

| Mục                    | Quy ước                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Base URL               | `http://localhost:4000/api/v1`                                                                                                              |
| Versioning             | Theo URL: `/api/v1`. Thay đổi phá vỡ tương thích → `/api/v2`, v1 giữ ≥ 6 tháng                                                              |
| Định dạng              | JSON UTF-8; field `camelCase`; thời gian ISO 8601 UTC (`2026-12-04T07:05:03.925Z`); ngày `YYYY-MM-DD`                                       |
| ID                     | UUID. Public dùng `slug`, admin dùng `id`                                                                                                   |
| Xác thực               | `Authorization: Bearer <accessToken>`; refresh token ở cookie `yd_rt` (httpOnly)                                                            |
| Header                 | `X-Request-Id` (tùy chọn, server trả lại); `X-Requested-With: fetch` bắt buộc cho `/auth/refresh`, `/auth/logout`                           |
| Rate limit             | Mặc định 120 req/phút/IP; `/auth/*` 10 req/phút/IP; `/search/suggest` 60 req/phút/IP; `/contact` 3 req/giờ/IP. Vượt → `429` + `Retry-After` |
| Ngôn ngữ thông báo lỗi | Tiếng Việt (`message`), `code` cố định tiếng Anh để FE xử lý                                                                                |

## 2. Phân trang chuẩn

Query: `page` (mặc định 1, tối đa 200), `pageSize` (mặc định 20, tối đa 50; admin tối đa 100), `sort` (whitelist theo endpoint, dạng `field` hoặc `-field`).

```json
{
  "data": [{ "id": "…" }],
  "meta": { "page": 1, "pageSize": 20, "total": 134, "totalPages": 7 }
}
```

Response một đối tượng: `{ "data": { … } }`. Response không có nội dung: `204`.

## 3. Format lỗi chuẩn

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ",
    "details": [{ "field": "name", "code": "too_small", "message": "Tên phải có ít nhất 2 ký tự" }],
    "requestId": "01JEXAMPLE…"
  }
}
```

| HTTP | `code`                                     | Khi nào                                                          |
| ---- | ------------------------------------------ | ---------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`                         | Body/query/param sai                                             |
| 400  | `BAD_REQUEST`                              | Yêu cầu không hợp lệ khác                                        |
| 401  | `UNAUTHENTICATED`                          | Thiếu/sai/hết hạn access token                                   |
| 401  | `INVALID_CREDENTIALS`                      | Đăng nhập sai (thông báo chung, không lộ email có tồn tại)       |
| 401  | `REFRESH_TOKEN_INVALID`                    | Refresh token sai/hết hạn/bị dùng lại                            |
| 403  | `FORBIDDEN`                                | Không đủ quyền                                                   |
| 403  | `ACCOUNT_LOCKED`                           | Tài khoản bị khóa                                                |
| 403  | `PRIVILEGE_ESCALATION`                     | Vi phạm luật chống nâng quyền                                    |
| 404  | `NOT_FOUND`                                | Không tồn tại hoặc không được phép thấy (public không phân biệt) |
| 409  | `CONFLICT`                                 | Trùng unique (slug, email, mã, số đăng ký)                       |
| 409  | `INVALID_STATE_TRANSITION`                 | Chuyển trạng thái workflow không hợp lệ                          |
| 409  | `REFERENCE_CONFLICT`                       | Xóa khi còn tham chiếu (ví dụ danh mục còn sản phẩm)             |
| 413  | `PAYLOAD_TOO_LARGE`                        | File/body quá lớn                                                |
| 415  | `UNSUPPORTED_MEDIA_TYPE`                   | File không phải ảnh hợp lệ                                       |
| 422  | `IMPORT_VALIDATION_FAILED`                 | File import có lỗi dòng                                          |
| 429  | `RATE_LIMITED` / `TOO_MANY_LOGIN_ATTEMPTS` |                                                                  |
| 500  | `INTERNAL_ERROR`                           | Lỗi không lường trước (không lộ chi tiết)                        |

## 4. Health

| Method | Path            | Quyền  | Mô tả                                                                             |
| ------ | --------------- | ------ | --------------------------------------------------------------------------------- |
| GET    | `/health`       | Public | Liveness `{ status, service, version, timestamp, uptimeSeconds }` (đã có từ INIT) |
| GET    | `/health/ready` | Public | Readiness: `{ status, checks: { database, redis } }`, 503 nếu lỗi                 |

## 5. Auth (GĐ3)

| Method | Path                    | Quyền                | Mô tả                                           |
| ------ | ----------------------- | -------------------- | ----------------------------------------------- |
| POST   | `/auth/register`        | Public               | Đăng ký (role USER)                             |
| POST   | `/auth/login`           | Public               | Đăng nhập                                       |
| POST   | `/auth/refresh`         | Public (cookie)      | Đổi refresh token (rotate) lấy access token mới |
| POST   | `/auth/logout`          | Public (cookie)      | Thu hồi refresh token family hiện tại           |
| POST   | `/auth/logout-all`      | Auth                 | Thu hồi mọi phiên                               |
| GET    | `/auth/me`              | Auth                 | User + roles + permissions                      |
| POST   | `/auth/change-password` | `profile:update_own` | Đổi mật khẩu (thu hồi các phiên khác)           |
| POST   | `/auth/forgot-password` | Public               | Gửi email đặt lại (luôn trả 202)                |
| POST   | `/auth/reset-password`  | Public               | Đặt lại bằng token một lần                      |

**POST `/auth/register`**

```json
// request
{ "email": "an.nguyen@example.com", "password": "Mk-manh-2026!", "fullName": "Nguyễn Văn An" }
// 201
{ "data": { "id": "0193…", "email": "an.nguyen@example.com", "fullName": "Nguyễn Văn An" } }
```

Chính sách mật khẩu: 10–128 ký tự, có ít nhất 3 trong 4 nhóm (thường, hoa, số, ký tự đặc biệt), không chứa email.

**POST `/auth/login`**

```json
// request
{ "email": "an.nguyen@example.com", "password": "Mk-manh-2026!" }
// 200  + Set-Cookie: yd_rt=<token>; HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth; Max-Age=2592000
{ "data": { "accessToken": "eyJ…", "tokenType": "Bearer", "expiresIn": 900 } }
```

**GET `/auth/me`**

```json
{
  "data": {
    "user": {
      "id": "0193…",
      "email": "editor@example.com",
      "fullName": "Biên tập viên",
      "avatarUrl": null
    },
    "roles": ["EDITOR"],
    "permissions": [
      "dashboard:read",
      "product:read",
      "product:create",
      "product:update",
      "product:submit"
    ]
  }
}
```

## 6. Public (đọc) – chỉ dữ liệu `PUBLISHED`, chưa xóa mềm

| Method | Path                           | Quyền  | Mô tả / Query                                                                                                            |
| ------ | ------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/home`                        | Public | Dữ liệu trang chủ: danh mục nổi bật, sản phẩm xem nhiều, mới cập nhật, bài viết nổi bật (section rỗng thì trả mảng rỗng) |
| GET    | `/categories/tree`             | Public | Cây danh mục (kèm `productCount`)                                                                                        |
| GET    | `/categories/{slug}`           | Public | Chi tiết danh mục + breadcrumb                                                                                           |
| GET    | `/categories/{slug}/products`  | Public | Sản phẩm thuộc danh mục và danh mục con; phân trang; `sort=name\|-updatedAt\|-views`                                     |
| GET    | `/products/{slug}`             | Public | Chi tiết sản phẩm (đầy đủ 10 nhóm)                                                                                       |
| GET    | `/products/{slug}/related`     | Public | Sản phẩm liên quan (cùng hoạt chất, rồi cùng danh mục), tối đa 8                                                         |
| GET    | `/ingredients`                 | Public | Danh sách hoạt chất; `q`, `letter` (A–Z), phân trang                                                                     |
| GET    | `/ingredients/{slug}`          | Public | Chi tiết hoạt chất                                                                                                       |
| GET    | `/ingredients/{slug}/products` | Public | Sản phẩm chứa hoạt chất; phân trang                                                                                      |
| GET    | `/diseases`                    | Public | Danh sách bệnh lý; `q`, `letter`                                                                                         |
| GET    | `/diseases/{slug}`             | Public | Chi tiết bệnh lý                                                                                                         |
| GET    | `/diseases/{slug}/products`    | Public | Sản phẩm liên quan theo nguồn công bố (kèm `relationType`)                                                               |
| GET    | `/manufacturers/{slug}`        | Public | Nhà sản xuất + sản phẩm                                                                                                  |
| GET    | `/article-categories`          | Public | Chuyên mục bài viết                                                                                                      |
| GET    | `/articles`                    | Public | `category`, `page`, `pageSize`, `sort=-publishedAt\|-views`                                                              |
| GET    | `/articles/{slug}`             | Public | Chi tiết bài viết (HTML đã sanitize, `toc`)                                                                              |
| GET    | `/articles/{slug}/related`     | Public | Bài liên quan                                                                                                            |
| GET    | `/lookups`                     | Public | Dạng bào chế, đường dùng, quốc gia, loại sản phẩm (cho bộ lọc)                                                           |
| POST   | `/contact`                     | Public | Gửi liên hệ (honeypot `website` phải rỗng, rate limit)                                                                   |
| POST   | `/analytics/views`             | Public | `{ entityType, entityId }` – ghi lượt xem (204)                                                                          |
| GET    | `/media/{key}`                 | Public | Phục vụ ảnh (local storage)                                                                                              |

Slug không tồn tại nhưng có trong `slug_redirects` → `200 { "data": { "redirectTo": "/san-pham/slug-moi" } }` với header `X-Redirect: 301` để web gọi `permanentRedirect()`.

**GET `/products/{slug}`** (rút gọn)

```json
{
  "data": {
    "id": "0193…",
    "code": "SP-000001",
    "slug": "mau-vien-nen-paracetamol",
    "name": "[MẪU] Viên nén Paracetamol",
    "tradeName": null,
    "isSample": true,
    "productType": "DRUG",
    "prescriptionType": "UNKNOWN",
    "dosageForm": { "id": "…", "name": "Viên nén" },
    "administrationRoute": { "id": "…", "name": "Đường uống" },
    "packaging": null,
    "originCountry": null,
    "manufacturer": { "slug": "mau-cong-ty-a", "name": "[MẪU] Công ty A", "country": null },
    "registration": { "number": null, "status": "UNKNOWN", "issuedAt": null, "expiresAt": null },
    "categories": [{ "slug": "giam-dau-ha-sot", "name": "Giảm đau, hạ sốt", "isPrimary": true }],
    "images": [
      {
        "url": "/api/v1/media/images/2026/12/…-md.webp",
        "alt": "…",
        "isPrimary": true,
        "variants": { "thumb": "…", "lg": "…" }
      }
    ],
    "ingredients": [
      {
        "ingredient": { "slug": "paracetamol", "name": "Paracetamol" },
        "strength": null,
        "isActive": true,
        "provenance": {
          "verificationStatus": "PENDING",
          "source": { "name": "[MẪU] Dữ liệu mẫu nội bộ", "type": "INTERNAL_SAMPLE" },
          "sourceUrl": null,
          "sourceAccessedAt": null,
          "verifiedBy": null,
          "verifiedAt": null
        }
      }
    ],
    "facts": {
      "DESCRIPTION": {
        "html": "<p>Dữ liệu mẫu – không dùng cho mục đích y khoa.</p>",
        "updatedAt": "2026-12-04T00:00:00Z",
        "provenance": {
          "verificationStatus": "PENDING",
          "source": { "name": "[MẪU] Dữ liệu mẫu nội bộ", "type": "INTERNAL_SAMPLE" }
        }
      },
      "INDICATIONS": null,
      "DOSAGE_ADMINISTRATION": null
    },
    "diseases": [],
    "references": [],
    "provenance": { "verificationStatus": "PENDING", "verifiedBy": null, "verifiedAt": null },
    "publishedAt": "2026-12-04T00:00:00Z",
    "updatedAt": "2026-12-04T00:00:00Z",
    "seo": { "title": null, "description": null, "noindex": true }
  }
}
```

`facts.<TYPE> = null` ⇒ FE hiển thị "Chưa có thông tin". `verifiedBy` chỉ trả tên hiển thị (không trả email).

## 7. Tìm kiếm (GĐ5)

| Method | Path               | Quyền  | Mô tả                                                                     |
| ------ | ------------------ | ------ | ------------------------------------------------------------------------- |
| GET    | `/search/products` | Public | Tìm + lọc + facet + sắp xếp + phân trang                                  |
| GET    | `/search/suggest`  | Public | Gợi ý khi gõ (`q` ≥ 2 ký tự), ≤ 8 mục, nhóm theo loại                     |
| GET    | `/search/all`      | Public | Tìm nhanh trên products, ingredients, diseases, articles (mỗi loại top 5) |

**GET `/search/products`** – query:

| Tham số                               | Kiểu                                              | Ví dụ             |
| ------------------------------------- | ------------------------------------------------- | ----------------- |
| `q`                                   | string ≤ 100                                      | `thuoc ha sot`    |
| `type`                                | `ProductType[]` (lặp lại hoặc phân tách dấu phẩy) | `DRUG,SUPPLEMENT` |
| `category`                            | slug[]                                            | `giam-dau-ha-sot` |
| `dosageForm`, `route`, `manufacturer` | slug[]                                            |                   |
| `origin`                              | ISO code[]                                        | `VN,FR`           |
| `registrationStatus`                  | enum[]                                            | `ACTIVE`          |
| `prescription`                        | `RX` \| `OTC` \| `NOT_APPLICABLE` \| `UNKNOWN`    |                   |
| `sort`                                | `relevance` \| `name` \| `-updatedAt` \| `-views` |                   |
| `page`, `pageSize`                    |                                                   |                   |

```json
{
  "data": [
    {
      "slug": "mau-vien-nen-paracetamol",
      "name": "[MẪU] Viên nén Paracetamol",
      "isSample": true,
      "productType": "DRUG",
      "prescriptionType": "UNKNOWN",
      "manufacturer": "[MẪU] Công ty A",
      "activeIngredients": ["Paracetamol"],
      "imageUrl": null,
      "verificationStatus": "PENDING",
      "highlight": { "name": "[MẪU] Viên nén <mark>Paracetamol</mark>" }
    }
  ],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 1,
    "totalPages": 1,
    "query": "paracetamol",
    "tookMs": 12
  },
  "facets": {
    "type": [{ "value": "DRUG", "label": "Thuốc", "count": 1 }],
    "category": [{ "value": "giam-dau-ha-sot", "label": "Giảm đau, hạ sốt", "count": 1 }],
    "prescription": [{ "value": "UNKNOWN", "label": "Chưa có thông tin", "count": 1 }]
  }
}
```

`highlight` chỉ chứa thẻ `<mark>` do server sinh trên chuỗi đã escape.

**GET `/search/suggest?q=para`**

```json
{
  "data": {
    "products": [{ "slug": "mau-vien-nen-paracetamol", "label": "[MẪU] Viên nén Paracetamol" }],
    "ingredients": [{ "slug": "paracetamol", "label": "Paracetamol" }],
    "diseases": [],
    "manufacturers": []
  }
}
```

## 8. Người dùng hiện tại (`/me`, GĐ3–4)

| Method | Path                        | Quyền                 | Mô tả                                     |
| ------ | --------------------------- | --------------------- | ----------------------------------------- |
| GET    | `/me/profile`               | Auth                  | Hồ sơ                                     |
| PATCH  | `/me/profile`               | `profile:update_own`  | `{ fullName, phone, avatarMediaId }`      |
| GET    | `/me/favorites`             | `favorite:manage_own` | Danh sách yêu thích, phân trang           |
| GET    | `/me/favorites/ids`         | `favorite:manage_own` | Mảng `productId` (đánh dấu nhanh trên UI) |
| PUT    | `/me/favorites/{productId}` | `favorite:manage_own` | Thêm (idempotent, 204)                    |
| DELETE | `/me/favorites/{productId}` | `favorite:manage_own` | Bỏ (idempotent, 204)                      |

## 9. Admin (`/admin/*`)

Mọi endpoint cần đăng nhập và permission tương ứng. Danh sách admin hỗ trợ `q`, bộ lọc theo field, `status`, `verificationStatus`, `includeDeleted` (cần `*:restore` hoặc `*:delete`), `sort`, phân trang.

### 9.1 Sản phẩm

| Method | Path                                    | Quyền             | Mô tả                                                                                         |
| ------ | --------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------- |
| GET    | `/admin/products`                       | `product:read`    | Danh sách; lọc `status`, `verificationStatus`, `category`, `type`, `manufacturer`, `isSample` |
| GET    | `/admin/products/{id}`                  | `product:read`    | Chi tiết bản làm việc (kèm revision đang chờ nếu có)                                          |
| POST   | `/admin/products`                       | `product:create`  | Tạo (DRAFT)                                                                                   |
| PATCH  | `/admin/products/{id}`                  | `product:update`  | Sửa; nếu PUBLISHED → tạo/cập nhật revision, trả `202 { revisionId }`                          |
| PUT    | `/admin/products/{id}/facts/{factType}` | `product:update`  | Đặt nội dung một fact `{ html, dataSourceId, sourceUrl, sourceAccessedAt, sourceNote }`       |
| DELETE | `/admin/products/{id}/facts/{factType}` | `product:update`  | Xóa fact                                                                                      |
| PUT    | `/admin/products/{id}/ingredients`      | `product:update`  | Thay toàn bộ danh sách hoạt chất                                                              |
| PUT    | `/admin/products/{id}/diseases`         | `product:update`  | Thay danh sách bệnh lý liên quan                                                              |
| PUT    | `/admin/products/{id}/categories`       | `product:update`  | `{ categoryIds, primaryCategoryId }`                                                          |
| PUT    | `/admin/products/{id}/images`           | `product:update`  | `[{ mediaId, alt, sortOrder, isPrimary }]`                                                    |
| PUT    | `/admin/products/{id}/references`       | `product:update`  | Danh sách tài liệu tham khảo                                                                  |
| DELETE | `/admin/products/{id}`                  | `product:delete`  | Xóa mềm (204)                                                                                 |
| POST   | `/admin/products/{id}/restore`          | `product:restore` | Khôi phục                                                                                     |
| POST   | `/admin/products/{id}/submit`           | `product:submit`  | Gửi duyệt                                                                                     |
| POST   | `/admin/products/{id}/withdraw`         | `product:submit`  | Rút lại yêu cầu duyệt                                                                         |
| POST   | `/admin/products/{id}/unpublish`        | `product:publish` | PUBLISHED → ARCHIVED                                                                          |
| POST   | `/admin/products/{id}/republish`        | `product:publish` | ARCHIVED → PUBLISHED                                                                          |
| GET    | `/admin/products/import/template`       | `product:import`  | Tải file Excel mẫu                                                                            |
| POST   | `/admin/products/import`                | `product:import`  | Upload (multipart) → `import_jobs` VALIDATED + preview + lỗi theo dòng                        |
| GET    | `/admin/import-jobs/{id}`               | `product:import`  | Trạng thái, lỗi                                                                               |
| POST   | `/admin/import-jobs/{id}/confirm`       | `product:import`  | Ghi dữ liệu (bản ghi vào DRAFT, fact `PENDING`)                                               |
| GET    | `/admin/products/export`                | `product:export`  | Export Excel theo bộ lọc hiện tại (stream)                                                    |

**POST `/admin/products`**

```json
// request
{
  "name": "[MẪU] Viên nén Paracetamol",
  "tradeName": null,
  "productType": "DRUG",
  "prescriptionType": "UNKNOWN",
  "manufacturerId": "0193…",
  "dosageFormId": "0193…",
  "administrationRouteId": "0193…",
  "originCountryCode": null,
  "packaging": null,
  "shortDescription": "Dữ liệu mẫu – không dùng cho mục đích y khoa.",
  "registrationNumber": null,
  "categoryIds": ["0193…"],
  "primaryCategoryId": "0193…",
  "isSample": true,
  "slug": null
}
// 201
{ "data": { "id": "0193…", "code": "SP-000001", "slug": "mau-vien-nen-paracetamol", "status": "DRAFT" } }
```

`slug` null → sinh từ `name` (tiếng Việt không dấu); trùng → thêm hậu tố `-2`, `-3`.

### 9.2 Kiểm duyệt

| Method | Path                                  | Quyền                                  | Mô tả                                               |
| ------ | ------------------------------------- | -------------------------------------- | --------------------------------------------------- |
| GET    | `/admin/reviews`                      | `review:read`                          | Hàng đợi; lọc `entityType`, `status`, `submittedBy` |
| GET    | `/admin/reviews/{revisionId}`         | `review:read`                          | Snapshot + diff với bản đã xuất bản                 |
| POST   | `/admin/reviews/{revisionId}/approve` | `<entity>:verify` + `<entity>:publish` | Duyệt và xuất bản (four-eyes)                       |
| POST   | `/admin/reviews/{revisionId}/reject`  | `<entity>:verify`                      | Từ chối (bắt buộc `note`)                           |

```json
// POST /admin/reviews/{id}/approve
{
  "note": "Đã đối chiếu tờ HDSD",
  "verification": "VERIFIED",
  "facts": { "INDICATIONS": "VERIFIED", "INTERACTIONS": "REFERENCE" },
  "ingredients": { "0193…": "VERIFIED" }
}
// 200
{ "data": { "revisionId": "…", "status": "APPROVED", "entityStatus": "PUBLISHED" } }
```

### 9.3 Danh mục, hoạt chất, bệnh lý, nhà sản xuất, nguồn, lookup

| Resource      | Endpoint                                                                                                                                                                                                                                      | Quyền                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Danh mục      | `GET /admin/categories/tree`, `POST /admin/categories`, `PATCH /admin/categories/{id}`, `DELETE /admin/categories/{id}` (409 `REFERENCE_CONFLICT` nếu còn sản phẩm/danh mục con), `PUT /admin/categories/reorder` `[{id,parentId,sortOrder}]` | `category:read` / `category:manage`         |
| Hoạt chất     | `GET/POST /admin/ingredients`, `GET/PATCH/DELETE /admin/ingredients/{id}`, `POST …/{id}/submit\|withdraw\|unpublish\|republish\|restore`                                                                                                      | `ingredient:*`                              |
| Bệnh lý       | như hoạt chất với `/admin/diseases`                                                                                                                                                                                                           | `disease:*`                                 |
| Nhà sản xuất  | `GET/POST /admin/manufacturers`, `GET/PATCH/DELETE /admin/manufacturers/{id}`                                                                                                                                                                 | `manufacturer:read` / `manufacturer:manage` |
| Nguồn dữ liệu | `GET/POST /admin/data-sources`, `GET/PATCH/DELETE /admin/data-sources/{id}`                                                                                                                                                                   | `data_source:read` / `data_source:manage`   |
| Lookup        | `GET/POST /admin/lookups/{dosage-forms\|routes}`, `PATCH/DELETE …/{id}`                                                                                                                                                                       | `lookup:manage`                             |

### 9.4 Bài viết

| Method                | Path                                            | Quyền                     |
| --------------------- | ----------------------------------------------- | ------------------------- |
| GET                   | `/admin/articles`                               | `article:read`            |
| GET                   | `/admin/articles/{id}`                          | `article:read`            |
| POST                  | `/admin/articles`                               | `article:create`          |
| PATCH                 | `/admin/articles/{id}`                          | `article:update`          |
| DELETE                | `/admin/articles/{id}`                          | `article:delete`          |
| POST                  | `/admin/articles/{id}/submit` \| `withdraw`     | `article:submit`          |
| POST                  | `/admin/articles/{id}/unpublish` \| `republish` | `article:publish`         |
| GET/POST/PATCH/DELETE | `/admin/article-categories[/{id}]`              | `article_category:manage` |

Body bài viết: `{ title, slug?, categoryId, excerpt, contentHtml, coverMediaId, seoTitle, seoDescription, ogImageMediaId, isSample }`. `contentHtml` được sanitize ở server; response trả bản đã sanitize.

### 9.5 Media

| Method | Path                | Quyền          | Mô tả                                                                           |
| ------ | ------------------- | -------------- | ------------------------------------------------------------------------------- |
| POST   | `/admin/media`      | `media:upload` | multipart `files[]` (≤ 10 file, mỗi file ≤ 5 MB, jpg/png/webp theo magic bytes) |
| DELETE | `/admin/media/{id}` | `media:delete` | Xóa mềm (409 nếu đang được dùng)                                                |

```json
// 201
{
  "data": [
    {
      "id": "0193…",
      "url": "/api/v1/media/images/2026/12/….webp",
      "width": 1200,
      "height": 900,
      "variants": { "thumb": "…", "md": "…", "lg": "…" }
    }
  ]
}
```

### 9.6 Người dùng, vai trò, audit

| Method | Path                            | Quyền              | Mô tả                                                                                   |
| ------ | ------------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| GET    | `/admin/users`                  | `user:read`        | Lọc `q`, `role`, `status`                                                               |
| GET    | `/admin/users/{id}`             | `user:read`        |                                                                                         |
| GET    | `/admin/users/{id}/activity`    | `user:read`        | Audit log của user (phân trang)                                                         |
| POST   | `/admin/users`                  | `user:create`      | `{ email, fullName, password?, roleCodes }` (không có password → gửi link đặt mật khẩu) |
| PATCH  | `/admin/users/{id}`             | `user:update`      |                                                                                         |
| POST   | `/admin/users/{id}/lock`        | `user:lock`        | `{ reason }` – tăng `token_version`, thu hồi phiên                                      |
| POST   | `/admin/users/{id}/unlock`      | `user:lock`        |                                                                                         |
| PUT    | `/admin/users/{id}/roles`       | `user:assign_role` | `{ roleCodes: [...] }` – kiểm tra luật chống nâng quyền                                 |
| DELETE | `/admin/users/{id}`             | `user:delete`      | Xóa mềm                                                                                 |
| GET    | `/admin/roles`                  | `role:read`        | Role + permissions                                                                      |
| GET    | `/admin/permissions`            | `role:read`        | Toàn bộ permission                                                                      |
| POST   | `/admin/roles`                  | `role:manage`      | Tạo role                                                                                |
| PATCH  | `/admin/roles/{id}`             | `role:manage`      | Sửa tên/mô tả                                                                           |
| PUT    | `/admin/roles/{id}/permissions` | `role:manage`      | `{ permissionCodes }`                                                                   |
| DELETE | `/admin/roles/{id}`             | `role:manage`      | Không xóa được role hệ thống / role đang gán                                            |
| GET    | `/admin/audit-logs`             | `audit:read`       | Lọc `actorId`, `action`, `resourceType`, `resourceId`, `from`, `to`                     |

### 9.7 Dashboard, liên hệ

| Method | Path                                           | Quyền            | Mô tả                                                              |
| ------ | ---------------------------------------------- | ---------------- | ------------------------------------------------------------------ |
| GET    | `/admin/dashboard/summary`                     | `dashboard:read` | `{ products, drugs, categories, users, articles, pendingReviews }` |
| GET    | `/admin/dashboard/recent-products`             | `dashboard:read` | 10 sản phẩm mới                                                    |
| GET    | `/admin/dashboard/activity`                    | `dashboard:read` | Hoạt động gần đây (từ audit, chỉ hành động nội dung)               |
| GET    | `/admin/dashboard/charts/products-by-category` | `dashboard:read` |                                                                    |
| GET    | `/admin/dashboard/charts/views`                | `dashboard:read` | `from`, `to` – lượt xem theo ngày                                  |
| GET    | `/admin/dashboard/charts/searches`             | `dashboard:read` | Lượt tra cứu theo ngày                                             |
| GET    | `/admin/dashboard/top-queries`                 | `dashboard:read` | Từ khóa phổ biến; `zeroResult=true` cho từ khóa không có kết quả   |
| GET    | `/admin/contact-messages`                      | `contact:read`   |                                                                    |
| PATCH  | `/admin/contact-messages/{id}`                 | `contact:manage` | `{ status }`                                                       |

## 10. Nội bộ web

| Method | Path (web)                  | Bảo vệ                       | Mô tả                                                                 |
| ------ | --------------------------- | ---------------------------- | --------------------------------------------------------------------- |
| POST   | `http://web/api/revalidate` | Header `x-revalidate-secret` | API gọi sau khi xuất bản/sửa/ẩn: `{ tags: ["product:<id>", "home"] }` |

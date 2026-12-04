# TESTING PLAN

> Tài liệu Giai đoạn 1. Mỗi giai đoạn viết test cho phần mình làm; GĐ8 bổ sung, rà soát và báo cáo (`docs/TEST_REPORT.md`).

## 1. Chiến lược

| Tầng                | Mục tiêu                                                                        | Công cụ                                                        | Vị trí                                                    | Chạy khi                                |
| ------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------- |
| Unit                | Hàm thuần, service (mock repository), guard, pipe, helper tiếng Việt, component | Vitest; React Testing Library + jsdom (web)                    | `*.spec.ts` cạnh code (api, shared), `*.test.ts(x)` (web) | Mỗi commit (`pnpm test`)                |
| Integration (API)   | Endpoint thật + DB/Redis thật: validate, quyền, transaction, SQL search         | Vitest + Supertest + **Testcontainers** (Postgres 17, Redis 7) | `apps/api/test/**/*.e2e-spec.ts`                          | `pnpm --filter @yduoc/api test:e2e`, CI |
| E2E (UI)            | Luồng người dùng xuyên suốt trên trình duyệt                                    | Playwright (Chromium; WebKit cho mobile viewport)              | `apps/web/e2e/`                                           | CI, trước khi nghiệm thu                |
| Visual / responsive | Ảnh chụp 375/768/1280/1536                                                      | Playwright screenshot                                          | `apps/web/e2e/visual/`                                    | GĐ7, GĐ8                                |
| Accessibility       | Vi phạm a11y tự động                                                            | `@axe-core/playwright`                                         | Trong e2e                                                 | GĐ7, GĐ8                                |
| Performance         | p50/p95, throughput API; Core Web Vitals                                        | k6 (API), Lighthouse CI (web)                                  | `perf/`                                                   | GĐ5 (search), GĐ7, GĐ8                  |
| Security            | Kịch bản tấn công phổ biến                                                      | Integration test + kiểm thủ công có checklist                  | `apps/api/test/security/`                                 | GĐ8                                     |

**Nguyên tắc**

- Test integration dùng **DB riêng cho mỗi lần chạy** (container Testcontainers, migrate từ đầu, seed tối thiểu bằng factory). Không chạy test trên DB dev.
- Dữ liệu test do **factory** sinh (`test/factories`), mọi tên có tiền tố `[MẪU]`/`[TEST]`, không chứa thông tin y khoa thật.
- Không skip/xóa test để cho qua. Test flaky phải sửa hoặc ghi rõ trong ROADMAP (nợ kỹ thuật).
- Bug sửa xong phải có test tái hiện.

**Ngưỡng độ phủ (Vitest coverage v8)**: `packages/shared` ≥ 90% dòng; `apps/api` service + guard ≥ 80%; `apps/web` lib/hooks ≥ 70%. Không đặt ngưỡng cho file cấu hình/bootstrap.

## 2. Test case chính theo module

### 2.1 Shared / tiện ích

| ID    | Test case                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------- |
| SH-01 | `normalizeVi`: "Thuốc hạ sốt" → "thuoc ha sot"; "ĐÔNG Y" → "dong y"; khoảng trắng/ký tự đặc biệt gộp đúng; chuỗi rỗng |
| SH-02 | `normalizeVi` (JS) cho kết quả **giống hệt** `vi_normalize` (SQL) trên bộ ≥ 200 chuỗi mẫu (integration)               |
| SH-03 | `slugifyVi`: "[MẪU] Viên nén A 500" → "mau-vien-nen-a-500"                                                            |
| SH-04 | Zod schema: product, article, auth, search query – hợp lệ / thiếu field / sai kiểu / quá dài                          |
| SH-05 | `ROLE_DEFAULTS` không cấp `role:manage` cho role khác SUPER_ADMIN                                                     |

### 2.2 Database & Backend lõi (GĐ2)

| ID     | Test case                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| DB-01  | `db:reset` (migrate + seed) chạy sạch trên DB trống, chạy seed 2 lần không lỗi (idempotent)                                          |
| DB-02  | CHECK: không đặt `VERIFIED` khi thiếu nguồn/người duyệt; `is_sample` sản phẩm bắt buộc tiền tố `[MẪU]`                               |
| DB-03  | Partial unique: tạo lại slug sau khi xóa mềm thành công; trùng slug khi chưa xóa → 409                                               |
| DB-04  | Seed: mọi bản ghi `is_sample` có `[MẪU]`, không fact nào có nội dung khác câu chuẩn "Dữ liệu mẫu – …", không có số đăng ký/hàm lượng |
| API-01 | Public list chỉ trả `PUBLISHED`, không trả bản ghi đã xóa mềm; chi tiết bản ghi DRAFT → 404                                          |
| API-02 | Phân trang: `meta` đúng; `pageSize` > 50 → 400; `page` vượt → `data: []`                                                             |
| API-03 | CRUD mỗi resource: tạo → đọc → sửa → xóa mềm → khôi phục; audit được ghi                                                             |
| API-04 | Format lỗi chuẩn cho 400/404/409/500 có `requestId`                                                                                  |
| API-05 | Xóa danh mục còn sản phẩm → 409 `REFERENCE_CONFLICT`                                                                                 |
| API-06 | `refresh_product_search` cập nhật khi đổi tên sản phẩm/hoạt chất                                                                     |
| MED-01 | Upload jpg/png/webp hợp lệ → tạo đủ biến thể WebP                                                                                    |
| MED-02 | File `.php` đổi đuôi `.jpg`, SVG, GIF, file 6 MB → 415/413; tên file lưu là UUID                                                     |
| HLT-01 | `/health/ready` trả 503 khi DB/Redis không truy cập được                                                                             |

### 2.3 Auth & RBAC (GĐ3)

| ID    | Test case                                                                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| AU-01 | Đăng ký → role USER; body chứa `roles: ["ADMIN"]` bị bỏ qua                                                                              |
| AU-02 | Mật khẩu yếu → 400 với chi tiết chính sách                                                                                               |
| AU-03 | Đăng nhập đúng → access token + cookie refresh có `HttpOnly`, `SameSite`, `Path`                                                         |
| AU-04 | Sai mật khẩu và email không tồn tại → **cùng** thông báo, thời gian phản hồi tương đương                                                 |
| AU-05 | Sai 5 lần / 15 phút theo email hoặc 20 lần theo IP → 429 `TOO_MANY_LOGIN_ATTEMPTS`                                                       |
| AU-06 | Refresh rotate: token cũ dùng lại → 401 và **cả family bị thu hồi**                                                                      |
| AU-07 | Logout → refresh token không dùng được                                                                                                   |
| AU-08 | Khóa tài khoản → đăng nhập 403; access token cũ bị từ chối (token_version)                                                               |
| AU-09 | Quên mật khẩu: luôn 202; token dùng một lần, hết hạn sau 30 phút; đặt lại thu hồi mọi phiên                                              |
| AU-10 | Access token hết hạn / chữ ký sai / thuật toán `none` → 401                                                                              |
| RB-01 | **Ma trận**: với mỗi role (sinh user từ `ROLE_DEFAULTS`) × mỗi endpoint admin → 2xx hoặc 403 đúng như RBAC_DESIGN §4 (test sinh tự động) |
| RB-02 | Quét route: không route nào (ngoài `@Public`) thiếu metadata quyền                                                                       |
| RB-03 | User tự gán role cho chính mình → 403 `PRIVILEGE_ESCALATION`                                                                             |
| RB-04 | ADMIN gán `ADMIN`/`SUPER_ADMIN` → 403; ADMIN sửa user ADMIN khác → 403                                                                   |
| RB-05 | Không xóa/khóa/gỡ role SUPER_ADMIN cuối cùng → 409                                                                                       |
| RB-06 | Thêm permission mới vào role qua DB → có hiệu lực sau khi cache hết hạn, không cần sửa code                                              |
| WF-01 | EDITOR tạo → submit → PHARMACIST approve → bản ghi PUBLISHED, `verified_by/at` ghi đúng                                                  |
| WF-02 | EDITOR gọi approve → 403; PHARMACIST approve revision của chính mình → 403                                                               |
| WF-03 | Reject không có lý do → 400                                                                                                              |
| WF-04 | Sửa sản phẩm PUBLISHED → public vẫn trả bản cũ cho tới khi duyệt revision                                                                |
| WF-05 | Chuyển trạng thái sai (DRAFT → approve) → 409 `INVALID_STATE_TRANSITION`                                                                 |
| AL-01 | Các hành động trong RBAC_DESIGN §6 đều sinh audit log với `before/after`, không chứa mật khẩu/token                                      |

### 2.4 Public website (GĐ4)

| ID     | Test case                                                                                                                  |
| ------ | -------------------------------------------------------------------------------------------------------------------------- |
| WEB-01 | Mọi trang public render với dữ liệu từ API, không lỗi console                                                              |
| WEB-02 | Mỗi trang có trạng thái loading, empty, error (mock API lỗi)                                                               |
| WEB-03 | Chi tiết sản phẩm: đủ 10 tab; fact null hiển thị "Chưa có thông tin"; disclaimer luôn hiển thị; sản phẩm `[MẪU]` có banner |
| WEB-04 | Yêu thích: thêm/bỏ có optimistic update, rollback khi lỗi; chưa đăng nhập → chuyển tới đăng nhập                           |
| WEB-05 | Form liên hệ: validate, honeypot, rate limit                                                                               |
| WEB-06 | Không có link chết (crawler Playwright duyệt toàn site → không 404)                                                        |
| WEB-07 | 404/500 tùy chỉnh                                                                                                          |

### 2.5 Tìm kiếm (GĐ5)

| ID    | Test case                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------- |
| SR-01 | "paracetamol", "Paracetamol", "PARACETAMOL" → cùng kết quả                                          |
| SR-02 | "paracetamon" (sai chính tả) → có sản phẩm chứa Paracetamol                                         |
| SR-03 | "thuoc ha sot" (không dấu) → khớp danh mục/công dụng "Thuốc hạ sốt"                                 |
| SR-04 | Xếp hạng: khớp mã chính xác > bắt đầu bằng > chứa > tương tự                                        |
| SR-05 | Facet count đúng khi kết hợp nhiều bộ lọc                                                           |
| SR-06 | Sort whitelist; giá trị lạ → 400                                                                    |
| SR-07 | `q` > 100 ký tự → 400; `q` chứa `' OR 1=1 --`, `%`, `_`, `\` → không lỗi, không trả toàn bộ dữ liệu |
| SR-08 | `search_logs` ghi `query_norm`, không có user id/IP                                                 |
| SR-09 | Suggest ≤ 8 mục, nhóm đúng loại, cache Redis hit lần 2                                              |
| SR-10 | p95 `/search/products` < 300ms, `/search/suggest` < 150ms trên 10.000 sản phẩm (k6, DB benchmark)   |
| SR-11 | UI: URL sync (q, filter, sort, page), back/forward đúng, autocomplete điều hướng bằng bàn phím      |
| IM-01 | Import CSV/JSON/Excel: dòng thiếu trường, sai enum, trùng mã/số đăng ký → báo lỗi đúng dòng & cột   |
| IM-02 | Import thành công → bản ghi `DRAFT`, fact `PENDING`, audit `IMPORT`                                 |

### 2.6 Admin (GĐ6)

| ID    | Test case                                                                                                      |
| ----- | -------------------------------------------------------------------------------------------------------------- |
| AD-01 | Đăng nhập từng role → menu đúng theo permission                                                                |
| AD-02 | Gọi API vượt quyền trực tiếp (bỏ qua UI) → 403                                                                 |
| AD-03 | Luồng EDITOR → PHARMACIST → public (E2E)                                                                       |
| AD-04 | DataTable: phân trang server, sort, filter, giữ bộ lọc khi quay lại                                            |
| AD-05 | Import Excel có dòng lỗi → hiển thị lỗi theo dòng; export mở được bằng Excel (kiểm tra bằng `exceljs` đọc lại) |
| AD-06 | Cảnh báo rời form chưa lưu; xác nhận trước khi xóa                                                             |
| AD-07 | Dashboard: biểu đồ ẩn khi không có dữ liệu; số liệu khớp truy vấn DB                                           |
| AD-08 | Kéo thả sắp xếp danh mục được lưu                                                                              |

### 2.7 UI/UX, SEO, hiệu năng (GĐ7)

| ID     | Test case                                                                                                                   |
| ------ | --------------------------------------------------------------------------------------------------------------------------- |
| UX-01  | Ảnh chụp 375/768/1280/1536 không tràn ngang (`scrollWidth <= clientWidth`)                                                  |
| UX-02  | axe: 0 vi phạm mức serious/critical trên các trang chính                                                                    |
| UX-03  | `prefers-reduced-motion` → không có animation reveal                                                                        |
| UX-04  | Dark mode không nháy khi tải trang (kiểm tra class trước hydrate)                                                           |
| SEO-01 | Metadata động, canonical, OG cho sản phẩm/bài viết/danh mục                                                                 |
| SEO-02 | `sitemap.xml` không chứa bản ghi `is_sample`/DRAFT; `robots.txt` chặn `/admin`, `/api`                                      |
| SEO-03 | JSON-LD hợp lệ; không khai báo dữ liệu chưa `VERIFIED` như đã xác minh                                                      |
| SEO-04 | Đổi slug → slug cũ 301 sang slug mới                                                                                        |
| PF-01  | Lighthouse mobile (trang chủ, tra cứu, chi tiết): Performance ≥ 85, A11y ≥ 95, SEO ≥ 95; LCP < 2.5s, CLS < 0.1, INP < 200ms |

### 2.8 Bảo mật (GĐ8)

| ID     | Test case                                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01 | SQLi vào `q`, filter, sort, `id`                                                                                                  |
| SEC-02 | XSS: `<script>`, `onerror=`, `javascript:` trong bài viết, tên sản phẩm, fact → bị loại bỏ khi lưu và không thực thi khi hiển thị |
| SEC-03 | Upload giả mạo (polyglot, đổi đuôi, quá lớn, nhiều file)                                                                          |
| SEC-04 | API admin: không token / token hết hạn / role thấp → 401/403                                                                      |
| SEC-05 | IDOR: thao tác favorites/hồ sơ của người khác bằng cách đổi id → không thể                                                        |
| SEC-06 | Brute-force đăng nhập bị khóa; rate limit contact                                                                                 |
| SEC-07 | CORS chỉ cho origin trong `CORS_ORIGINS`; cookie refresh không gửi cross-site                                                     |
| SEC-08 | Header: CSP, HSTS (prod), `X-Content-Type-Options`, `frame-ancestors`                                                             |
| SEC-09 | Log không chứa mật khẩu, token, cookie                                                                                            |

## 3. E2E chính (Playwright)

1. Khách: trang chủ → tìm "thuoc ha sot" → lọc → xem chi tiết → thấy disclaimer, badge, "Chưa có thông tin".
2. Đăng ký → đăng nhập → yêu thích sản phẩm → xem trang yêu thích → bỏ yêu thích → đăng xuất.
3. EDITOR tạo sản phẩm (có ảnh, fact có nguồn) → gửi duyệt → PHARMACIST duyệt → sản phẩm xuất hiện trên public.
4. ADMIN import Excel (có dòng lỗi) → sửa → import lại → export.
5. ADMIN khóa tài khoản → người bị khóa bị đăng xuất ở request tiếp theo.
6. Luồng 1–2 trên viewport mobile (iPhone 13).

## 4. Môi trường và CI

- **Local**: `pnpm test` (unit), `pnpm --filter @yduoc/api test:e2e` (cần Docker cho Testcontainers), `pnpm --filter @yduoc/web e2e` (cần stack chạy).
- **CI (GitHub Actions, GĐ8)**: job `lint` → `typecheck` → `unit` → `integration` (service Docker) → `build` → `e2e` (docker compose + seed) → upload báo cáo Playwright/coverage.

## 5. Tiêu chí nghiệm thu

1. Toàn bộ test unit + integration + e2e xanh trên CI, không test bị skip mà không có lý do ghi trong ROADMAP.
2. Ma trận RBAC (RB-01) phủ 100% endpoint admin.
3. Các tiêu chí tìm kiếm SR-01…SR-03 đạt trên dữ liệu mẫu; SR-10 đạt ngưỡng hiệu năng (có số liệu).
4. Không lỗ hổng mức High/Critical trong checklist bảo mật §2.8.
5. Lighthouse đạt ngưỡng PF-01 hoặc có giải thích.
6. Rà soát dữ liệu: không có thông tin y dược bịa; mọi trang chi tiết có disclaimer, nguồn, trạng thái xác minh, ngày cập nhật.
7. Cài đặt từ đầu theo README trên máy sạch chạy được.

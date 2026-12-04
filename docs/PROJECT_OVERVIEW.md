# PROJECT OVERVIEW – Nền tảng tra cứu thông tin y dược

> Tài liệu Giai đoạn 1. Liên quan: [SYSTEM_ARCHITECTURE](./SYSTEM_ARCHITECTURE.md) · [DATABASE_DESIGN](./DATABASE_DESIGN.md) · [API_DOCUMENTATION](./API_DOCUMENTATION.md) · [RBAC_DESIGN](./RBAC_DESIGN.md) · [UI_UX_GUIDELINE](./UI_UX_GUIDELINE.md) · [TESTING_PLAN](./TESTING_PLAN.md) · [ROADMAP](./ROADMAP.md) · [ASSUMPTIONS](./ASSUMPTIONS.md)

## 1. Mục tiêu

Xây dựng một hệ thống **tra cứu thông tin y dược có tổ chức và đáng tin cậy** cho người Việt:

1. Tra cứu nhanh, chính xác: tìm được khi gõ không dấu, gõ sai chính tả nhẹ, theo tên, hoạt chất, nhà sản xuất, mã sản phẩm…
2. **Minh bạch về độ tin cậy**: mọi thông tin quan trọng đều ghi nguồn, ngày cập nhật, trạng thái xác minh và người kiểm duyệt.
3. **Quy trình kiểm duyệt chuyên môn**: nội dung y dược do dược sĩ duyệt trước khi xuất bản.
4. Quản trị dữ liệu hiệu quả: CRUD, import/export Excel, lịch sử thay đổi, audit log.

**Không phải** website bán hàng: không giỏ hàng, không giá bán, không thanh toán, không kê đơn.

## 2. Đối tượng người dùng

| Nhóm                    | Nhu cầu chính                                              | Vai trò hệ thống |
| ----------------------- | ---------------------------------------------------------- | ---------------- |
| Người dân / bệnh nhân   | Tra cứu thông tin thuốc, hoạt chất, bệnh lý; đọc kiến thức | GUEST, USER      |
| Dược sĩ, nhân viên y tế | Tra cứu nhanh, đối chiếu hoạt chất, số đăng ký, nguồn      | GUEST, USER      |
| Biên tập viên           | Nhập liệu, viết bài, gửi duyệt                             | EDITOR           |
| Dược sĩ kiểm duyệt      | Duyệt nội dung chuyên môn, xác minh nguồn                  | PHARMACIST       |
| Quản trị viên           | Quản lý dữ liệu, người dùng, cấu hình                      | ADMIN            |
| Chủ hệ thống            | Toàn quyền, quản lý vai trò và quyền                       | SUPER_ADMIN      |

## 3. Phạm vi

### 3.1 Trong phạm vi (in scope)

- **Loại nội dung**: thuốc, thực phẩm chức năng (TPCN), dược liệu/đông y, thiết bị y tế (TBYT), sản phẩm chăm sóc sức khỏe, hoạt chất, bệnh lý, bài viết kiến thức.
- **Public website**: trang chủ, tra cứu, danh mục, chi tiết sản phẩm (10 tab), hoạt chất, bệnh lý, kiến thức y dược, giới thiệu, liên hệ, đăng nhập, đăng ký, quên/đặt lại mật khẩu, hồ sơ, sản phẩm yêu thích, trang 404/500.
- **Admin dashboard**: thống kê, quản lý sản phẩm, danh mục, nhà sản xuất, hoạt chất, bệnh lý, nguồn dữ liệu, bài viết, người dùng, vai trò/quyền, hàng đợi kiểm duyệt, audit log, import/export Excel.
- **Backend**: REST API `/api/v1`, xác thực JWT + refresh token, RBAC, tìm kiếm tiếng Việt, upload ảnh, thống kê lượt xem/tìm kiếm.
- **Phi chức năng**: bảo mật, SEO, hiệu năng, accessibility, dark mode, responsive.

### 3.2 Ngoài phạm vi (out of scope, phiên bản 1)

- Bán hàng, giỏ hàng, giá, tồn kho, thanh toán, nhà thuốc gần đây.
- Kê đơn, gợi ý điều trị, chẩn đoán, công cụ tính liều, chatbot tư vấn y khoa.
- Kiểm tra tương tác thuốc tự động giữa nhiều sản phẩm (chỉ hiển thị thông tin tương tác **đã được công bố** cho từng sản phẩm).
- Crawl hoặc sinh tự động dữ liệu y dược (xem [DATA_SOURCES](./DATA_SOURCES.md) ở GĐ5; mọi import cần sự đồng ý của chủ dự án).
- Đăng nhập mạng xã hội (OAuth), 2FA, đa ngôn ngữ (UI chỉ tiếng Việt; kiến trúc không chặn việc thêm sau).
- Ứng dụng di động native.
- Bình luận / đánh giá sản phẩm của người dùng.

## 4. Chức năng theo module

| Module                                                                   | Chức năng chính                                                                              | Giai đoạn                           |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Catalog** (products, categories, manufacturers, ingredients, diseases) | CRUD, cây danh mục, quan hệ sản phẩm–hoạt chất–bệnh lý, thông tin chi tiết theo 10 nhóm, ảnh | GĐ2, GĐ4, GĐ6                       |
| **Facts & Verification**                                                 | Mỗi nhóm thông tin nhạy cảm có nguồn, trạng thái xác minh, người duyệt                       | GĐ2, GĐ5                            |
| **Content workflow**                                                     | DRAFT → PENDING_REVIEW → PUBLISHED / REJECTED, bản sửa đổi (revision) có diff                | GĐ2 (dữ liệu), GĐ3 (luật), GĐ6 (UI) |
| **Articles**                                                             | Bài viết, chuyên mục, SEO, nháp/xuất bản/hẹn giờ                                             | GĐ2, GĐ4, GĐ6                       |
| **Search**                                                               | Tìm không dấu, gần đúng, gợi ý, facet, sắp xếp, phân trang, log                              | GĐ5                                 |
| **Data sources & Import**                                                | Danh mục nguồn, pipeline import CSV/JSON/Excel có validate, chống trùng                      | GĐ5, GĐ6                            |
| **Auth**                                                                 | Đăng ký, đăng nhập, refresh, logout, đổi/quên mật khẩu, khóa tài khoản                       | GĐ3                                 |
| **RBAC**                                                                 | Role, permission `resource:action`, guard mặc định deny, chống tự nâng quyền                 | GĐ3                                 |
| **Audit**                                                                | Ghi log hành động quan trọng, tra cứu trong admin                                            | GĐ3, GĐ6                            |
| **Media**                                                                | Upload ảnh an toàn, resize, WebP, lưu qua interface storage                                  | GĐ2                                 |
| **Engagement**                                                           | Yêu thích, lượt xem, liên hệ                                                                 | GĐ4                                 |
| **Analytics**                                                            | Dashboard: tổng số, lượt xem, lượt tra cứu, từ khóa phổ biến/không có kết quả                | GĐ6                                 |
| **SEO**                                                                  | Metadata, OG, JSON-LD, sitemap, robots, slug redirect 301                                    | GĐ7                                 |

## 5. Công nghệ

| Lớp                | Công nghệ                                                                       | Ghi chú                                       |
| ------------------ | ------------------------------------------------------------------------------- | --------------------------------------------- |
| Web                | Next.js 16 (App Router, Cache Components), React 19, TypeScript strict          | Public + admin chung một app                  |
| UI                 | Tailwind CSS 4, shadcn/ui (Radix), Framer Motion, lucide-react                  | Design tokens ở UI_UX_GUIDELINE               |
| Data FE            | TanStack Query (admin, tương tác client), Server Components fetch (public, SEO) |                                               |
| Form               | React Hook Form + Zod (schema dùng chung từ `@yduoc/shared`)                    |                                               |
| API                | NestJS 12 (ESM), REST, OpenAPI/Swagger                                          |                                               |
| Validate BE        | Zod qua `StandardSchemaValidationPipe` (Nest 12)                                | Cùng schema với FE                            |
| ORM / migration    | **Drizzle ORM + drizzle-kit** (`@nestjs/drizzle`)                               | Lý do ở SYSTEM_ARCHITECTURE §2.3              |
| Database           | PostgreSQL 17 + `unaccent`, `pg_trgm`                                           |                                               |
| Cache / rate limit | Redis 7                                                                         | Cache gợi ý, đếm lượt xem, khóa đăng nhập sai |
| Auth               | JWT access token (15 phút) + refresh token rotate (cookie httpOnly), Argon2id   |                                               |
| File               | Interface `StorageService`, bản đầu lưu local; `sharp` xử lý ảnh                | Đổi sang S3 không sửa nghiệp vụ               |
| Excel              | `exceljs`                                                                       | Import/export                                 |
| Rich text          | TipTap (editor), `sanitize-html` (BE, khi lưu)                                  |                                               |
| Chart              | Recharts (dynamic import)                                                       | Chỉ admin                                     |
| Test               | Vitest, Supertest, Testcontainers (Postgres/Redis), Playwright, k6              |                                               |
| Hạ tầng            | pnpm monorepo, Docker Compose, GitHub Actions (GĐ8)                             |                                               |

## 6. Rủi ro chính

### 6.1 Rủi ro dữ liệu y dược (ưu tiên cao nhất)

| Rủi ro                                                               | Hậu quả                                          | Biện pháp                                                                                                                                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thông tin sai/bịa (liều, chỉ định, chống chỉ định…)                  | Gây hại sức khỏe người dùng, trách nhiệm pháp lý | Luật "không bịa" trong CLAUDE.md; seed chỉ có `[MẪU]`; trường trống hiện "Chưa có thông tin"; bắt buộc nguồn khi nhập thông tin nhạy cảm; PHARMACIST duyệt trước khi xuất bản |
| Dữ liệu mẫu bị hiểu là dữ liệu thật                                  | Người dùng tin vào dữ liệu giả                   | `is_sample = true`, tiền tố `[MẪU]`, banner "Dữ liệu mẫu" trên trang, loại khỏi sitemap, `noindex`                                                                            |
| Thông tin lỗi thời (thuốc bị thu hồi, hết hạn số đăng ký)            | Người dùng dùng thông tin cũ                     | Lưu `registration_status`, ngày hết hạn, `updated_at` từng fact; hiển thị ngày cập nhật; cảnh báo khi số đăng ký hết hạn                                                      |
| Nguồn không rõ ràng hoặc vi phạm bản quyền                           | Mất uy tín, rủi ro pháp lý                       | Bảng `data_sources` có loại nguồn và ghi chú pháp lý; không crawl khi chưa được đồng ý (GĐ5)                                                                                  |
| Hiểu nhầm là lời khuyên điều trị                                     | Người dùng tự điều trị                           | Disclaimer bắt buộc; không có tính năng khuyến nghị; trang bệnh lý chỉ liệt kê sản phẩm "liên quan theo nguồn công bố"                                                        |
| Thông tin chưa xác minh hiển thị như đã xác minh (kể cả với bot SEO) | Sai lệch                                         | Badge trạng thái ở từng section; JSON-LD chỉ khai báo dữ liệu `VERIFIED` (GĐ7)                                                                                                |
| Sửa nội dung đã xuất bản không qua duyệt                             | Thông tin sai lọt ra public                      | Sửa nội dung đã PUBLISHED tạo **revision** chờ duyệt; bản public chỉ đổi khi được duyệt                                                                                       |

### 6.2 Rủi ro kỹ thuật

| Rủi ro                                             | Biện pháp                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Phiên bản mới (Next 16, Nest 12) khác kiến thức cũ | Đọc tài liệu đi kèm trong `node_modules` / docs.nestjs.com trước khi code (CLAUDE.md)             |
| Tìm kiếm tiếng Việt chậm khi dữ liệu lớn           | Cột chuẩn hóa + GIN trigram, bảng `product_search` phi chuẩn hóa, benchmark 10.000 bản ghi ở GĐ5  |
| Leo thang quyền                                    | Guard mặc định deny, test ma trận role × endpoint, luật cấp role theo `level`                     |
| Upload độc hại                                     | Kiểm tra magic bytes, whitelist, giới hạn kích thước, re-encode bằng `sharp`, tên file ngẫu nhiên |
| XSS qua rich text                                  | Sanitize khi lưu (BE) + CSP                                                                       |
| Docker chưa sẵn sàng trên máy dev                  | Ghi trong README; test integration cần Docker (Testcontainers)                                    |

### 6.3 Rủi ro dự án

- **Không có nguồn dữ liệu thật** ở thời điểm phát triển → hệ thống chạy với dữ liệu mẫu. Cần chủ dự án quyết định nguồn dữ liệu và pháp lý trước khi vận hành thật (xem câu hỏi mở trong báo cáo GĐ1).
- Phạm vi lớn → làm theo giai đoạn, mỗi giai đoạn có Definition of Done rõ ràng.

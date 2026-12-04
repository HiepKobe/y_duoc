# 01 – PLAN: Phân tích yêu cầu và thiết kế kiến trúc (Giai đoạn 1)

Đọc `CLAUDE.md` trước. Giai đoạn này **chỉ viết tài liệu thiết kế, chưa viết code tính năng**. Tài liệu phải đủ cụ thể để các giai đoạn sau code theo được.

## Yêu cầu đầy đủ của hệ thống (đầu vào để phân tích)

**Loại nội dung:** thuốc, thực phẩm chức năng, dược liệu/đông y, thiết bị y tế, sản phẩm chăm sóc sức khỏe, hoạt chất, bệnh lý, bài viết kiến thức.

**Public website:** trang chủ (header, logo, menu, thanh tìm kiếm lớn, banner, danh mục nổi bật, thuốc phổ biến, sản phẩm mới, kiến thức nổi bật, bài viết, giới thiệu, footer); trang tra cứu; trang chi tiết sản phẩm; danh mục; kiến thức y dược và chi tiết bài viết; tra cứu hoạt chất; tra cứu bệnh lý; giới thiệu; liên hệ; đăng nhập; đăng ký; hồ sơ; sản phẩm yêu thích.

**Tra cứu:** theo tên thuốc, tên sản phẩm, hoạt chất, thành phần, nhà sản xuất, nhóm thuốc, danh mục, công dụng, mã sản phẩm. Hỗ trợ tìm gần đúng, không dấu, gợi ý khi gõ, lọc nâng cao, sắp xếp, phân trang, đếm kết quả. Bộ lọc: nhóm sản phẩm, dạng bào chế, đường dùng, nhà sản xuất, xuất xứ, tình trạng lưu hành, kê đơn hoặc không kê đơn.

**Chi tiết sản phẩm:** tên, tên thương mại, hoạt chất, hình ảnh, nhà sản xuất, xuất xứ, nhóm, thành phần, hàm lượng, dạng bào chế, quy cách, công dụng công bố, chỉ định, chống chỉ định, cảnh báo/thận trọng, tác dụng không mong muốn, tương tác thuốc, hướng dẫn sử dụng, bảo quản, đăng ký lưu hành, nguồn tham khảo, ngày cập nhật. Chia 10 tab: Tổng quan, Thành phần, Công dụng và chỉ định, Hướng dẫn sử dụng, Chống chỉ định, Tác dụng phụ, Tương tác thuốc, Cảnh báo, Nhà sản xuất, Tài liệu tham khảo.

**Admin:** dashboard (tổng sản phẩm, thuốc, danh mục, người dùng, bài viết; sản phẩm mới; hoạt động gần đây; biểu đồ; lượt truy cập và lượt tra cứu); quản lý sản phẩm (CRUD, tìm, lọc, import/export Excel, upload nhiều ảnh, trạng thái hiển thị, nguồn dữ liệu); danh mục (cha/con, ảnh, mô tả, thứ tự); bài viết (CRUD, ảnh, SEO, nháp/xuất bản); người dùng (danh sách, tạo, sửa, khóa/mở, gán quyền, lịch sử hoạt động).

**Vai trò:** SUPER_ADMIN, ADMIN, EDITOR, PHARMACIST (kiểm duyệt chuyên môn, duyệt trước khi xuất bản), USER, GUEST.

**Bảng tham khảo:** users, roles, permissions, user_roles, role_permissions, products, product_categories, categories, ingredients, product_ingredients, manufacturers, diseases, product_diseases, articles, article_categories, product_images, favorites, audit_logs, data_sources.

**Phi chức năng:** bảo mật (JWT, refresh token, BCrypt/Argon2, validate, chống SQLi/XSS, CORS, giới hạn đăng nhập, bảo vệ upload, audit log); SEO (meta, Open Graph, sitemap, robots, URL thân thiện); hiệu năng (lazy load, tối ưu ảnh, code splitting, cache, Core Web Vitals).

## Tài liệu cần tạo trong `/docs`

1. **PROJECT_OVERVIEW.md**: mục tiêu, đối tượng người dùng, phạm vi (in/out of scope), danh sách chức năng theo module, công nghệ, rủi ro chính (đặc biệt rủi ro dữ liệu y dược).
2. **SYSTEM_ARCHITECTURE.md**: sơ đồ kiến trúc (Mermaid), phân chia module FE và BE, luồng chính (tìm kiếm, xem chi tiết, đăng nhập/refresh, tạo sản phẩm, gửi duyệt, xuất bản), chiến lược cache, lưu file, xử lý lỗi, logging, cấu trúc thư mục chi tiết.
3. **DATABASE_DESIGN.md**: ERD (Mermaid `erDiagram`), từng bảng với cột, kiểu, ràng buộc, index, giải thích. Bắt buộc có:
   - `created_at`, `updated_at`, `deleted_at` (soft delete), `status`.
   - Mô hình nguồn và xác minh: `verification_status`, `verified_by`, `verified_at`, `data_source_id`, `source_url`, `source_accessed_at`, ở mức sản phẩm và các field nhạy cảm (đề xuất cách lưu: bảng `product_facts` theo loại thông tin, hoặc JSONB có metadata; chọn một và giải thích).
   - Bảng phục vụ thống kê: `search_logs`, `page_views` (hoặc tương đương).
   - Chiến lược tìm kiếm: cột `search_vector` / cột không dấu, index GIN `pg_trgm`.
   - Quy ước seed dữ liệu mẫu (`is_sample`).
4. **API_DOCUMENTATION.md**: danh sách endpoint theo nhóm (auth, public, admin), method, path, quyền yêu cầu, request/response mẫu, format lỗi chuẩn, format phân trang chuẩn, versioning `/api/v1`.
5. **RBAC_DESIGN.md**: danh sách permission dạng `resource:action` (ví dụ `product:create`, `product:delete`, `product:verify`, `article:publish`, `user:manage`, `role:manage`), ma trận role × permission, quy tắc chống tự nâng quyền, quy trình duyệt nội dung (DRAFT → PENDING_REVIEW → PUBLISHED / REJECTED), những hành động ghi audit log.
6. **UI_UX_GUIDELINE.md**: design tokens (màu hex, light và dark), typography (font hỗ trợ tiếng Việt tốt), spacing, radius, shadow, breakpoints, danh sách component dùng chung, layout public và admin, quy tắc animation (thời lượng, easing, khi nào dùng), các trạng thái loading/empty/error, accessibility.
7. **TESTING_PLAN.md**: chiến lược (unit, integration, e2e), công cụ, test case chính cho từng module, tiêu chí nghiệm thu.

## Thêm 2 file điều phối
- **docs/ROADMAP.md**: checklist chi tiết cho các giai đoạn 2–8 dưới đây, mỗi mục có tiêu chí hoàn thành:
  - GĐ2 Database và Backend API lõi
  - GĐ3 Authentication và RBAC
  - GĐ4 Public Website
  - GĐ5 Tra cứu và tích hợp dữ liệu
  - GĐ6 Admin Dashboard
  - GĐ7 UI/UX, animation, responsive, SEO
  - GĐ8 Kiểm thử, sửa lỗi, tối ưu hiệu năng, nghiệm thu
- **docs/ASSUMPTIONS.md**: mọi giả định đã đưa ra.

## Kết thúc
Commit `docs(phase-1): system design`. Báo cáo: tóm tắt quyết định kiến trúc quan trọng, các câu hỏi mở cần tôi xác nhận (nếu có). **Dừng lại chờ tôi review trước khi sang Giai đoạn 2.**

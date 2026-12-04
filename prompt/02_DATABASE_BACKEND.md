# 02 – Giai đoạn 2: Database và Backend API lõi

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/DATABASE_DESIGN.md`, `docs/API_DOCUMENTATION.md`, `docs/SYSTEM_ARCHITECTURE.md`.

## Phạm vi
Hiện thực database và các API đọc/ghi dữ liệu lõi. Auth và RBAC đầy đủ để **Giai đoạn 3**, nhưng phải chừa sẵn chỗ gắn guard (decorator/middleware) cho từng endpoint ghi dữ liệu.

## Nhiệm vụ
1. **Migration** cho toàn bộ bảng trong DATABASE_DESIGN.md: khóa chính, khóa ngoại, unique, index, soft delete, timestamp. Bật extension `unaccent`, `pg_trgm`. Migration phải chạy lại được từ đầu trên DB trống.
2. **Seed**:
   - Roles, permissions, role_permissions đúng ma trận trong RBAC_DESIGN.md.
   - 1 tài khoản SUPER_ADMIN lấy từ biến môi trường (không hardcode mật khẩu).
   - Danh mục, nhà sản xuất, hoạt chất, bệnh lý, sản phẩm, bài viết **mẫu**: gắn `is_sample = true`, tên có "[MẪU]", các trường y khoa để trống hoặc ghi rõ "Dữ liệu mẫu – không dùng cho mục đích y khoa". Không bịa liều lượng, chỉ định, số đăng ký.
3. **Kiến trúc backend**: module theo domain (products, categories, manufacturers, ingredients, diseases, articles, media, data-sources, favorites, users, audit). Mỗi module có controller → service → repository, DTO có validate.
4. **API** theo API_DOCUMENTATION.md:
   - Public (đọc): danh sách có phân trang, chi tiết theo `slug`, chỉ trả bản ghi `PUBLISHED` và chưa xóa mềm.
   - Admin (ghi): CRUD đầy đủ cho các resource trên, soft delete, đổi trạng thái hiển thị.
   - Format chuẩn: phân trang `{ data, meta: { page, pageSize, total, totalPages } }`, lỗi `{ error: { code, message, details } }`.
5. **Upload ảnh** (media module): kiểm tra MIME thật (magic bytes), whitelist jpg/png/webp, giới hạn dung lượng, đổi tên file ngẫu nhiên, tạo bản resize/webp, lưu qua interface storage.
6. **Hạ tầng chung**: global exception filter, logging có request id, config validate khi khởi động, health check `/api/v1/health`, Swagger tại `/api/docs`, CORS theo biến môi trường.
7. **Test**: unit test service quan trọng, integration test cho các endpoint CRUD với DB test (Testcontainers hoặc DB riêng).

## Không làm ở giai đoạn này
Giao diện, login, JWT, kiểm tra quyền thật (chỉ để hook sẵn), tìm kiếm nâng cao (GĐ5).

## Definition of Done
- [ ] `migrate` + `seed` chạy sạch trên DB trống.
- [ ] Toàn bộ endpoint trong tài liệu (trừ auth) chạy được, hiện trên Swagger.
- [ ] Test integration CRUD pass.
- [ ] Không có dữ liệu y dược bịa đặt trong seed.
- [ ] Cập nhật API_DOCUMENTATION.md nếu có sai khác, cập nhật ROADMAP, commit `feat(phase-2): database & core api`, báo cáo.

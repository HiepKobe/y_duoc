# 06 – Giai đoạn 6: Admin Dashboard

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/RBAC_DESIGN.md`, `docs/UI_UX_GUIDELINE.md`.

## Layout
- Route group `/admin`, layout riêng: sidebar thu gọn được (lưu trạng thái), topbar (breadcrumb, tìm kiếm nhanh, thông báo, menu tài khoản), responsive (sidebar thành drawer trên mobile).
- Menu và nút hành động hiển thị theo permission (`<Can>`), backend vẫn kiểm tra lại.
- Component dùng chung: `DataTable` (phân trang server-side, sort, filter, chọn nhiều, bulk action, cột tùy chọn), `FormBuilder`/form sections, `ConfirmDialog`, `ImageUploader` (nhiều ảnh, kéo thả, sắp xếp, chọn ảnh đại diện), `RichTextEditor` (output được sanitize), `StatusBadge`.

## Chức năng
1. **Dashboard**: thẻ thống kê (tổng sản phẩm, thuốc, danh mục, người dùng, bài viết), sản phẩm mới thêm, hoạt động gần đây (từ audit_logs), biểu đồ (sản phẩm theo danh mục, lượt tra cứu theo ngày, từ khóa phổ biến, từ khóa không có kết quả). Chỉ hiện biểu đồ khi có dữ liệu thật; không dùng số liệu giả.
2. **Sản phẩm**: danh sách (tìm, lọc theo danh mục/trạng thái/xác minh), tạo/sửa (form chia section theo 10 nhóm thông tin, mỗi field quan trọng chọn được nguồn), xem chi tiết, xóa mềm và khôi phục, đổi trạng thái hiển thị, upload nhiều ảnh, gửi duyệt.
   - **Import Excel**: tải file mẫu, upload, xem trước, validate từng dòng, báo lỗi theo dòng, xác nhận rồi mới ghi; bản ghi import vào trạng thái PENDING. Dùng lại pipeline GĐ5.
   - **Export Excel**: theo bộ lọc hiện tại.
3. **Hàng đợi kiểm duyệt** (PHARMACIST): danh sách PENDING_REVIEW, xem diff thay đổi, duyệt / từ chối kèm lý do, ghi người duyệt và thời điểm.
4. **Danh mục**: cây cha/con, kéo thả sắp xếp thứ tự, ảnh đại diện, mô tả, không cho xóa danh mục đang có sản phẩm nếu chưa chuyển.
5. **Nhà sản xuất, Hoạt chất, Bệnh lý, Nguồn dữ liệu**: CRUD.
6. **Bài viết**: tạo/sửa với editor, ảnh, chuyên mục, SEO (meta title, description, slug, ảnh OG, xem trước kết quả Google), lưu nháp / gửi duyệt / xuất bản / hẹn giờ (nếu hợp lý).
7. **Người dùng**: danh sách, tạo, sửa, khóa/mở khóa, gán role (theo luật chống nâng quyền), xem lịch sử hoạt động.
8. **Vai trò và quyền** (SUPER_ADMIN): xem/sửa ma trận role × permission, tạo role mới.
9. **Audit log**: tra cứu theo người dùng, hành động, resource, thời gian.

## Yêu cầu UX
Toast cho mọi thao tác, xác nhận trước thao tác nguy hiểm, cảnh báo khi rời form chưa lưu, validate inline, giữ bộ lọc khi quay lại danh sách.

## Definition of Done
- [ ] Đăng nhập lần lượt bằng từng role (EDITOR, PHARMACIST, ADMIN, SUPER_ADMIN) và kiểm tra thấy đúng menu, đúng quyền; gọi API trực tiếp vượt quyền bị 403.
- [ ] Luồng đầy đủ: EDITOR tạo sản phẩm → gửi duyệt → PHARMACIST duyệt → xuất hiện trên public website.
- [ ] Import file Excel có dòng lỗi được báo lỗi chính xác; export mở được trong Excel.
- [ ] Cập nhật ROADMAP, commit `feat(phase-6): admin dashboard`, báo cáo.

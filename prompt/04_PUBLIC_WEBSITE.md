# 04 – Giai đoạn 4: Public Website

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/UI_UX_GUIDELINE.md`, `docs/API_DOCUMENTATION.md`.

## Nguyên tắc
- Mọi dữ liệu lấy từ API thật (TanStack Query hoặc Server Components fetch). Không hardcode nội dung y dược trong FE.
- Dựng **design system trước**: tokens (Tailwind theme), Button, Input, Card, Badge, Tabs, Skeleton, EmptyState, ErrorState, Pagination, Breadcrumb, Modal/Drawer, Toast, `VerificationBadge`, `MedicalDisclaimer`, `SourceCitation`, `ProductCard`, `ArticleCard`.
- Phong cách: Medical Technology, clean, xanh dương / xanh lá / trắng, gradient nhẹ, bo góc, shadow tinh tế. Mobile-first.
- Mỗi trang có đủ 3 trạng thái: loading (skeleton), empty, error.

## Trang cần làm
1. **Layout chung**: header (logo, menu, ô tìm kiếm thu gọn, nút đăng nhập/avatar; hiệu ứng khi cuộn), menu mobile dạng drawer, footer đầy đủ (liên kết, liên hệ, disclaimer).
2. **Trang chủ**: hero + thanh tìm kiếm lớn, danh mục nổi bật, thuốc phổ biến, sản phẩm mới cập nhật, kiến thức nổi bật, bài viết sức khỏe, khu giới thiệu nền tảng. Section nào không có dữ liệu thì ẩn hoặc empty state, không nhét dữ liệu giả.
3. **Danh mục**: cây danh mục cha/con, danh sách sản phẩm theo danh mục, phân trang.
4. **Chi tiết sản phẩm** `/san-pham/[slug]`:
   - Header: ảnh (gallery), tên, tên thương mại, hoạt chất, nhà sản xuất, xuất xứ, nhóm, badge kê đơn/không kê đơn, badge trạng thái xác minh, ngày cập nhật, nút yêu thích.
   - 10 tab/section: Tổng quan, Thành phần, Công dụng và chỉ định, Hướng dẫn sử dụng, Chống chỉ định, Tác dụng phụ, Tương tác thuốc, Cảnh báo, Nhà sản xuất, Tài liệu tham khảo. Trên mobile dùng accordion hoặc tab cuộn ngang.
   - Trường trống → "Chưa có thông tin" (không suy diễn). Mỗi section hiển thị nguồn và trạng thái xác minh.
   - `MedicalDisclaimer` luôn hiển thị. Sản phẩm `is_sample` có banner "Dữ liệu mẫu".
   - Sản phẩm liên quan (cùng hoạt chất/danh mục).
5. **Hoạt chất** (danh sách + chi tiết, các sản phẩm chứa hoạt chất), **Bệnh lý** (danh sách + chi tiết, sản phẩm liên quan, không đưa khuyến nghị điều trị).
6. **Kiến thức y dược**: danh sách bài viết theo chuyên mục, chi tiết bài viết (mục lục, ảnh, bài liên quan, render HTML đã sanitize).
7. **Giới thiệu**, **Liên hệ** (form gửi thật lên API, có chống spam/rate limit).
8. **Hồ sơ cá nhân** (xem/sửa thông tin, đổi mật khẩu), **Sản phẩm yêu thích** (thêm/bỏ thật, có optimistic update).
9. Trang **404** và **500** tùy chỉnh.

Trang tra cứu đầy đủ sẽ làm ở Giai đoạn 5; ở đây chỉ cần ô tìm kiếm điều hướng tới `/tra-cuu?q=...` với kết quả cơ bản.

## Definition of Done
- [ ] Tất cả trang trên chạy với dữ liệu từ API, không lỗi console.
- [ ] Hiển thị đúng ở 375px, 768px, 1280px, 1536px.
- [ ] Không có nút hoặc link "chết".
- [ ] Cập nhật ROADMAP, commit `feat(phase-4): public website`, báo cáo kèm danh sách route.

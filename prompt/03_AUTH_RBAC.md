# 03 – Giai đoạn 3: Authentication và RBAC

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/RBAC_DESIGN.md`, `docs/API_DOCUMENTATION.md`.

## Nhiệm vụ Backend
1. **Auth**
   - Đăng ký (role mặc định USER), đăng nhập, refresh, logout, đổi mật khẩu, quên/đặt lại mật khẩu (token một lần, có hạn; gửi mail qua interface, môi trường dev log ra console).
   - Access token JWT ngắn hạn (~15 phút); refresh token dài hạn trong cookie `httpOnly`, `Secure`, `SameSite`, **rotate** mỗi lần refresh, lưu hash trong DB, thu hồi khi logout hoặc khi phát hiện dùng lại.
   - Mật khẩu hash Argon2id/BCrypt, chính sách độ mạnh mật khẩu.
   - Giới hạn đăng nhập sai (Redis): khóa tạm theo IP + tài khoản, trả lỗi chung chung không lộ tài khoản có tồn tại hay không.
   - Tài khoản bị khóa không đăng nhập được và token cũ bị vô hiệu.
2. **RBAC**
   - Guard kiểm tra permission dạng `resource:action` trên **mọi** endpoint ghi dữ liệu và endpoint admin. Mặc định deny.
   - Endpoint `GET /api/v1/auth/me` trả user + roles + permissions.
   - Chống tự nâng quyền: user không sửa được role của chính mình; chỉ SUPER_ADMIN gán SUPER_ADMIN/ADMIN; ADMIN chỉ quản lý user trong phạm vi được cấp; không xóa SUPER_ADMIN cuối cùng.
   - Hỗ trợ thêm role/permission mới qua DB, không phải sửa code.
3. **Quy trình duyệt nội dung**: DRAFT → PENDING_REVIEW → PUBLISHED / REJECTED. EDITOR tạo và gửi duyệt; PHARMACIST duyệt nội dung chuyên môn (ghi `verified_by`, `verified_at`); EDITOR không tự xuất bản sản phẩm thuốc nếu không có quyền.
4. **Audit log**: ghi đăng nhập, đăng nhập thất bại, tạo/sửa/xóa, đổi quyền, khóa tài khoản, duyệt/xuất bản (ai, lúc nào, IP, resource, giá trị trước và sau).

## Nhiệm vụ Frontend (nền tảng)
- API client có interceptor tự refresh token khi 401, xử lý hàng đợi request khi đang refresh.
- `AuthProvider`, hook `useAuth()`, `usePermission('product:create')`, component `<Can permission="...">`.
- Middleware Next.js chặn route `/admin/*` và trang cá nhân khi chưa đăng nhập hoặc không đủ quyền.
- Trang đăng nhập, đăng ký, quên mật khẩu, đặt lại mật khẩu: form có validate, thông báo lỗi rõ ràng.
- Ghi nhớ: ẩn nút trên UI chỉ là UX; backend vẫn phải chặn.

## Test bắt buộc
- Ma trận: với mỗi role, gọi mỗi endpoint admin → đúng 2xx/403. Viết thành test tự động dựa trên ma trận trong RBAC_DESIGN.md.
- Refresh token rotate, dùng lại token cũ bị từ chối; brute-force bị khóa; user tự nâng quyền bị 403.

## Definition of Done
- [ ] Toàn bộ test phân quyền pass.
- [ ] Không còn endpoint ghi dữ liệu nào thiếu guard (liệt kê để kiểm chứng).
- [ ] Cập nhật RBAC_DESIGN.md nếu thay đổi, ROADMAP, commit `feat(phase-3): auth & rbac`, báo cáo.

# Bộ prompt theo giai đoạn – Medical & Pharmaceutical Information Platform

Prompt gốc được tách thành **1 INIT + 1 PLAN + 7 prompt triển khai**. Mỗi lần chỉ dán **một** file vào agent (Claude Code, Cursor...), chờ xong, review, rồi mới sang file tiếp theo.

| Thứ tự | File | Mục đích | Đầu ra chính |
|---|---|---|---|
| 0 | `00_INIT.md` | Khởi tạo bối cảnh, luật làm việc, khung project | `CLAUDE.md`, khung monorepo, `docker-compose.yml`, `README.md` |
| 1 | `01_PLAN.md` | Phân tích và thiết kế (Giai đoạn 1) | 7 tài liệu thiết kế + `docs/ROADMAP.md` |
| 2 | `02_DATABASE_BACKEND.md` | Database, migration, seed, API lõi | Backend chạy được, CRUD API |
| 3 | `03_AUTH_RBAC.md` | Xác thực JWT và phân quyền RBAC | Login/refresh/logout, guard quyền, audit log |
| 4 | `04_PUBLIC_WEBSITE.md` | Giao diện public | Trang chủ, danh mục, chi tiết sản phẩm, bài viết... |
| 5 | `05_SEARCH_DATA.md` | Tra cứu và tích hợp dữ liệu | Tìm không dấu, gần đúng, gợi ý, lọc; luồng xác minh dữ liệu |
| 6 | `06_ADMIN_DASHBOARD.md` | Trang quản trị | Dashboard, CRUD, import/export Excel, duyệt nội dung |
| 7 | `07_UIUX_SEO_PERF.md` | Hoàn thiện UI/UX, animation, SEO | Responsive, dark mode, sitemap, Core Web Vitals |
| 8 | `08_TESTING_RELEASE.md` | Kiểm thử, sửa lỗi, nghiệm thu | Test suite xanh, báo cáo nghiệm thu |

## Thay đổi so với thứ tự gốc
Prompt gốc làm Admin (GĐ4) **trước** Auth/RBAC (GĐ5). Ở đây Auth/RBAC được đưa lên ngay sau Backend, vì Admin và mọi API ghi dữ liệu đều cần quyền. Nếu làm Admin trước thì phải quay lại sửa toàn bộ. Tra cứu (GĐ6 gốc) cũng được đưa lên trước Admin để trang public có dữ liệu thật sớm.

## Cách dùng
1. Tạo thư mục trống (hoặc mở project có sẵn), dán `00_INIT.md`.
2. Sau mỗi giai đoạn, agent phải cập nhật `docs/ROADMAP.md` và viết báo cáo cuối phase. Đọc báo cáo, chạy thử, rồi mới dán prompt tiếp theo.
3. Nếu bắt đầu session mới giữa chừng, dán `00_INIT.md` phần "Khi tiếp tục session" hoặc chỉ cần nói: *"Đọc CLAUDE.md và docs/ROADMAP.md rồi tiếp tục giai đoạn X"*.
4. Commit sau mỗi giai đoạn (agent được dặn tạo commit theo phase).

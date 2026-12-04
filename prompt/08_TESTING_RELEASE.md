# 08 – Giai đoạn 8: Kiểm thử, sửa lỗi, tối ưu và nghiệm thu

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/TESTING_PLAN.md`.

## 1. Bổ sung test theo TESTING_PLAN.md
- **Unit**: service, helper chuẩn hóa tiếng Việt, validate, permission check.
- **Integration (API)**: auth, phân quyền (ma trận đầy đủ), CRUD từng resource, tìm kiếm/lọc/phân trang, upload, import/export, dữ liệu không hợp lệ (thiếu trường, sai kiểu, quá dài, ký tự đặc biệt, ID không tồn tại).
- **E2E (Playwright)**: đăng ký → đăng nhập → tìm kiếm → xem chi tiết → yêu thích; luồng EDITOR → PHARMACIST → xuất bản; admin import Excel; khóa tài khoản; responsive trên viewport mobile.
- **Bảo mật**: SQL injection vào ô tìm kiếm và filter, XSS qua bài viết/tên sản phẩm, upload file giả mạo đuôi (ví dụ `.php` đổi tên `.jpg`, file quá lớn), truy cập API admin không token / token hết hạn / role thấp, IDOR (sửa favorites/hồ sơ người khác), brute-force đăng nhập, CORS, header bảo mật (CSP, HSTS, X-Content-Type-Options).
- **Hiệu năng**: load test API search và chi tiết sản phẩm (k6 hoặc autocannon), ghi p50/p95, throughput.

## 2. Rà soát dữ liệu y dược
- Quét toàn bộ seed, fixture, nội dung mặc định: không còn thông tin y khoa bịa đặt; dữ liệu mẫu được đánh dấu rõ.
- Mọi trang chi tiết có disclaimer, nguồn, trạng thái xác minh, ngày cập nhật.

## 3. Sửa lỗi
Chạy toàn bộ test, sửa tới khi xanh. Không xóa hay skip test để cho qua; nếu một test không còn đúng, giải thích lý do khi sửa.

## 4. Chuẩn bị bàn giao
- `README.md`: yêu cầu hệ thống, cài đặt, biến môi trường (giải thích từng biến), chạy dev bằng Docker, migrate/seed, chạy test, build production, tài khoản demo theo từng role (lấy từ env).
- `docker-compose.prod.yml` hoặc hướng dẫn deploy, CI (GitHub Actions: lint, typecheck, test, build).
- `docs/TEST_REPORT.md`: kết quả test, độ phủ, kết quả bảo mật, hiệu năng, lỗi còn tồn tại và mức độ.
- `CHANGELOG.md`.

## 5. Checklist nghiệm thu cuối
- [ ] Frontend kết nối Backend thật, API, Database hoạt động.
- [ ] Authentication và RBAC hoạt động, backend chặn đúng.
- [ ] CRUD đầy đủ; admin quản lý được dữ liệu; import/export chạy.
- [ ] Tìm kiếm (không dấu, gần đúng, gợi ý, lọc, sắp xếp, phân trang) hoạt động.
- [ ] Responsive desktop, tablet, mobile; không lỗi nghiêm trọng khi chạy.
- [ ] Không có dữ liệu y dược giả trình bày như dữ liệu thật.
- [ ] Cài đặt từ đầu theo README trên máy sạch chạy được.

Commit `chore(phase-8): testing & release prep`. Báo cáo cuối: tổng kết hệ thống, cách chạy, rủi ro còn lại, đề xuất bước tiếp theo.

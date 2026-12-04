# 00 – INIT: Khởi tạo bối cảnh dự án

Bạn là Senior Full-stack Developer, Software Architect và UI/UX Designer.
Chúng ta sẽ xây dựng **nền tảng tra cứu thông tin y dược** qua nhiều giai đoạn. Prompt này CHỈ dùng để khởi tạo bối cảnh và khung project. **Chưa viết tính năng.**

## 1. Bối cảnh dự án (tóm tắt)
Website tra cứu thông tin y dược: thuốc, thực phẩm chức năng, dược liệu/đông y, thiết bị y tế, sản phẩm chăm sóc sức khỏe, hoạt chất, bệnh lý, bài viết kiến thức.
Gồm 3 phần: **Public website**, **Admin dashboard**, **Backend API + Database**.
Đây là hệ thống tra cứu có tổ chức và đáng tin cậy, không phải website bán hàng.

## 2. Việc cần làm
1. Kiểm tra thư mục hiện tại:
   - Nếu đã có project: đọc toàn bộ cấu trúc, liệt kê stack đang dùng, **tận dụng stack hiện có**, không thay đổi khi chưa có lý do rõ ràng.
   - Nếu chưa có: dùng stack mặc định ở mục 3 (hoặc đề xuất thay thế kèm lý do).
2. Tạo khung monorepo (chưa có tính năng):
   ```
   /apps/web        # Next.js (public + admin, route group /admin)
   /apps/api        # Backend
   /packages/shared # types, schema validate, hằng số quyền dùng chung (nếu stack cho phép)
   /docs            # tài liệu thiết kế
   docker-compose.yml  # postgres, redis (và api, web nếu hợp lý)
   .env.example
   README.md
   ```
3. Cấu hình: TypeScript strict, ESLint, Prettier, `.editorconfig`, `.gitignore`, script `dev`, `build`, `lint`, `test` ở root.
4. Khởi tạo git, commit đầu tiên: `chore: init project skeleton`.
5. Tạo **`CLAUDE.md`** ở root (file luật dùng cho mọi giai đoạn sau) với nội dung ở mục 4.
6. Xác nhận `docker compose up -d` chạy được Postgres và Redis, app web/api khởi động được (trang trống / health check).

## 3. Stack mặc định
- Frontend: Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Framer Motion + TanStack Query + React Hook Form + Zod.
- Backend: Node.js NestJS (hoặc Java Spring Boot nếu tôi yêu cầu), RESTful API, OpenAPI/Swagger.
- Database: PostgreSQL (extension `unaccent`, `pg_trgm`) + ORM có migration (Prisma/TypeORM hoặc Flyway nếu Spring).
- Cache / rate limit: Redis.
- Auth: JWT access token ngắn hạn + refresh token (httpOnly cookie), mật khẩu Argon2/BCrypt.
- Lưu file: local storage qua interface (sau này đổi sang S3 được).

## 4. Nội dung bắt buộc của CLAUDE.md
Ghi rõ các luật sau (viết lại gọn, rõ ràng):

**Quy trình**
- Làm theo từng giai đoạn trong `docs/ROADMAP.md`. Không nhảy giai đoạn.
- Đầu mỗi giai đoạn: đọc `CLAUDE.md`, `docs/ROADMAP.md` và các tài liệu thiết kế liên quan.
- Cuối mỗi giai đoạn: chạy lint, build, test; cập nhật ROADMAP (tick checklist, ghi giả định, nợ kỹ thuật); commit `feat(phase-N): ...`; viết báo cáo ngắn: đã làm gì, cách chạy thử, việc còn lại.
- Có điểm chưa rõ: tự đưa ra giả định hợp lý, ghi vào `docs/ASSUMPTIONS.md`, rồi tiếp tục.

**Chất lượng code**
- Không viết code sơ sài, không có nút "chỉ để minh họa": mọi nút trên UI phải gọi chức năng thật hoặc bị ẩn hay disable kèm lý do.
- Không hardcode dữ liệu quan trọng. Tái sử dụng component, tách module rõ ràng, xử lý lỗi đầy đủ.
- Validate input ở cả FE (Zod) và BE. Backend là nơi quyết định quyền cuối cùng.

**Dữ liệu y dược (luật quan trọng nhất)**
- TUYỆT ĐỐI không tự bịa: thành phần, hàm lượng, liều lượng, chỉ định, chống chỉ định, tác dụng phụ, tương tác thuốc, số đăng ký lưu hành, thông tin nhà sản xuất.
- Dữ liệu mẫu (seed) phải được đánh dấu rõ là dữ liệu mẫu (`is_sample = true`, tên có tiền tố "[MẪU]") hoặc lấy từ nguồn công khai có ghi nguồn và ngày truy cập.
- Trường chưa có dữ liệu: hiển thị trạng thái "Chưa có thông tin", không tự điền.
- Mỗi thông tin quan trọng có: nguồn, đơn vị cung cấp, ngày cập nhật, trạng thái xác minh (VERIFIED / PENDING / REFERENCE / USER_CONTRIBUTED), người kiểm duyệt.
- Mọi trang sản phẩm, bệnh lý, bài viết có disclaimer: thông tin chỉ để tham khảo, không thay thế tư vấn, chẩn đoán hay chỉ định của bác sĩ, dược sĩ.
- Không đưa ra khuyến nghị điều trị hoặc kê đơn tự động.

**UI/UX**
- Phong cách Medical Technology, clean, chuyên nghiệp. Màu chủ đạo xanh dương, xanh lá, trắng. Responsive mobile-first.
- Animation mượt, có chừng mực, tôn trọng `prefers-reduced-motion`.

## 5. Khi tiếp tục session (dùng lại sau này)
> Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/ASSUMPTIONS.md`. Tóm tắt trạng thái hiện tại trong 5 dòng, rồi tiếp tục giai đoạn đang dở.

## 6. Kết thúc INIT
Dừng lại sau khi khung project chạy được. Báo cáo: stack đã chọn (và lý do), cấu trúc thư mục, lệnh chạy, những gì còn trống. **Chưa thiết kế database hay viết tính năng.**

# CLAUDE.md – Luật làm việc cho dự án Y Dược

Nền tảng **tra cứu thông tin y dược** (thuốc, TPCN, dược liệu/đông y, thiết bị y tế, sản phẩm chăm sóc sức khỏe, hoạt chất, bệnh lý, bài viết kiến thức). Gồm Public website, Admin dashboard, Backend API + Database. Đây là hệ thống tra cứu **đáng tin cậy**, không phải website bán hàng.

## Cấu trúc và lệnh

```
apps/web         Next.js 16 (App Router) – public + admin (route group /admin)
apps/api         NestJS 12 (ESM) – REST /api/v1, Swagger /api/docs
packages/shared  @yduoc/shared – types, schema, hằng số quyền dùng chung (build bằng tsc)
docs/            Tài liệu thiết kế, ROADMAP, ASSUMPTIONS
docker-compose.yml  Postgres 17 (unaccent, pg_trgm) + Redis 7
```

- Package manager: **pnpm** (workspace). Lệnh root: `pnpm dev | build | lint | typecheck | test | format`.
- `apps/web/AGENTS.md` và `apps/api/AGENTS.md`: ghi chú phiên bản Next/Nest mới. **Đọc tài liệu đi kèm** (`apps/web/node_modules/next/dist/docs/`, https://docs.nestjs.com/llms.txt) trước khi dùng API chưa chắc chắn.
- API là ESM: import tương đối kết thúc bằng `.js`; test dùng Vitest (`vi.fn()`).
- Sau khi sửa `packages/shared` phải build lại (`pnpm --filter @yduoc/shared build`; `pnpm dev` đã tự watch).

## Quy trình

- Làm theo từng giai đoạn trong `docs/ROADMAP.md`. **Không nhảy giai đoạn**, không làm trước việc của giai đoạn sau.
- **Đầu mỗi giai đoạn:** đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/ASSUMPTIONS.md` và các tài liệu thiết kế liên quan.
- **Cuối mỗi giai đoạn:**
  1. Chạy `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` – tất cả phải xanh.
  2. Cập nhật `docs/ROADMAP.md`: tick checklist, ghi giả định, nợ kỹ thuật.
  3. Commit `feat(phase-N): ...` (tài liệu: `docs(phase-N): ...`).
  4. Viết báo cáo ngắn: đã làm gì, cách chạy thử, việc còn lại. Dừng chờ review.
- Có điểm chưa rõ: tự đưa ra giả định hợp lý, ghi vào `docs/ASSUMPTIONS.md` (kèm lý do), rồi tiếp tục.

## Chất lượng code

- Không viết code sơ sài, không có nút "chỉ để minh họa": mọi nút trên UI phải gọi chức năng thật, hoặc bị ẩn / disable kèm lý do hiển thị cho người dùng.
- Không hardcode dữ liệu quan trọng (cấu hình qua env, dữ liệu qua DB/API).
- Tái sử dụng component, tách module rõ ràng, xử lý lỗi đầy đủ (loading / empty / error).
- TypeScript strict, không dùng `any` khi tránh được.
- Validate input ở **cả FE (Zod) và BE**. **Backend là nơi quyết định quyền cuối cùng** – FE ẩn nút chỉ là UX.
- Thêm hoặc sửa hành vi thì có test tương ứng.

## Dữ liệu y dược (LUẬT QUAN TRỌNG NHẤT)

- **TUYỆT ĐỐI không tự bịa**: thành phần, hàm lượng, liều lượng, chỉ định, chống chỉ định, tác dụng phụ, tương tác thuốc, số đăng ký lưu hành, thông tin nhà sản xuất.
- Dữ liệu mẫu (seed) phải:
  - được đánh dấu rõ: `is_sample = true` **và** tên có tiền tố `[MẪU]`; hoặc
  - lấy từ nguồn công khai, có ghi **nguồn (URL)** và **ngày truy cập**.
- Trường chưa có dữ liệu: hiển thị **"Chưa có thông tin"**, không tự điền.
- Mỗi thông tin quan trọng có: nguồn, đơn vị cung cấp, ngày cập nhật, trạng thái xác minh (`VERIFIED` / `PENDING` / `REFERENCE` / `USER_CONTRIBUTED`), người kiểm duyệt.
- Mọi trang sản phẩm, bệnh lý, bài viết có **disclaimer**: thông tin chỉ để tham khảo, không thay thế tư vấn, chẩn đoán hay chỉ định của bác sĩ, dược sĩ.
- Không đưa ra khuyến nghị điều trị hoặc kê đơn tự động.

## UI/UX

- Phong cách Medical Technology: clean, chuyên nghiệp. Màu chủ đạo xanh dương, xanh lá, trắng. Responsive **mobile-first**.
- Animation mượt, có chừng mực, luôn tôn trọng `prefers-reduced-motion`.
- Giao diện tiếng Việt, font hỗ trợ tiếng Việt tốt; tuân thủ accessibility (label, contrast, focus, `aria-*`).

## Bảo mật và riêng tư

- Không commit `.env`, secret, dữ liệu người dùng thật. Chỉ commit `.env.example`.
- Không thêm dịch vụ telemetry / SaaS bên thứ ba khi chưa được yêu cầu.

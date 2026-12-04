# Y Dược – Nền tảng tra cứu thông tin y dược

Website tra cứu thông tin thuốc, thực phẩm chức năng, dược liệu/đông y, thiết bị y tế, sản phẩm chăm sóc sức khỏe, hoạt chất, bệnh lý và bài viết kiến thức y dược.

> Thông tin trên nền tảng chỉ mang tính tham khảo, không thay thế tư vấn, chẩn đoán hay chỉ định của bác sĩ, dược sĩ.

## Stack

| Phần                 | Công nghệ                                                     |
| -------------------- | ------------------------------------------------------------- |
| Web (public + admin) | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| API                  | NestJS 12 (ESM), REST `/api/v1`, OpenAPI/Swagger              |
| Database             | PostgreSQL 17 (`unaccent`, `pg_trgm`)                         |
| Cache / rate limit   | Redis 7                                                       |
| Monorepo             | pnpm workspaces                                               |
| Test                 | Vitest                                                        |

## Cấu trúc

```
apps/web          Next.js – public website + admin (route group /admin)
apps/api          NestJS – REST API
packages/shared   @yduoc/shared – types, schema, hằng số dùng chung
docs/             Tài liệu thiết kế, ROADMAP, ASSUMPTIONS
docker/           Script khởi tạo Postgres (extension)
prompt/           Bộ prompt theo giai đoạn
```

## Yêu cầu

- Node.js ≥ 20.19 (xem `.nvmrc`)
- pnpm 10 (`corepack enable`)
- Docker + Docker Compose (user có quyền chạy `docker`)

## Chạy nhanh (script)

Cần sẵn: **Node ≥ 20.19**, **Docker** (Docker Desktop trên Windows/macOS). Script tự: tạo `.env` / `apps/web/.env.local` nếu chưa có, sinh `JWT_ACCESS_SECRET` và mật khẩu SUPER_ADMIN ngẫu nhiên khi đang trống (in ra **một lần**, lưu trong `.env`), cài dependencies, bật Postgres + Redis, migrate, seed rồi chạy.

| Linux / macOS    | Windows         | Tác dụng                                                  |
| ---------------- | --------------- | --------------------------------------------------------- |
| `./run.sh`       | `run.bat`       | Chế độ dev (hot reload) – web :3000, API :4000            |
| `./run.sh start` | `run.bat start` | Build rồi chạy bản production build (không theo dõi file) |
| `./run.sh setup` | `run.bat setup` | Chỉ cài đặt + chuẩn bị database                           |
| `./run.sh stop`  | `run.bat stop`  | Tắt Postgres + Redis (giữ dữ liệu)                        |

Biến tùy chọn: `SKIP_INSTALL=1` (bỏ qua `pnpm install`), `SKIP_SEED=1` (bỏ qua seed).

## Chạy dev (thủ công)

```bash
corepack enable
pnpm install

cp .env.example .env
cp apps/web/.env.example apps/web/.env.local

# Sửa .env:
#  - SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD (≥ 10 ký tự, ≥ 3/4 nhóm ký tự)
#  - JWT_ACCESS_SECRET: chuỗi ngẫu nhiên ≥ 32 ký tự, ví dụ: openssl rand -base64 48

pnpm db:up                              # Postgres + Redis
pnpm --filter @yduoc/shared build
pnpm --filter @yduoc/api db:migrate     # tạo bảng
pnpm --filter @yduoc/api db:seed        # quyền, vai trò, SUPER_ADMIN, danh mục, dữ liệu [MẪU]
pnpm dev                                # shared (watch) + api :4000 + web :3000
```

Dữ liệu `[MẪU]` chỉ để phát triển giao diện, không phải thông tin y khoa. Đặt `SEED_SAMPLE_DATA=false` để không tạo, hoặc `HIDE_SAMPLE_DATA=true` để ẩn khỏi trang public.

| URL                                 | Mô tả                                       |
| ----------------------------------- | ------------------------------------------- |
| http://localhost:3000               | Web                                         |
| http://localhost:4000/api/v1/health | Health check API                            |
| http://localhost:4000/api/docs      | Swagger (chỉ khi không phải production)     |
| http://localhost:3000/dang-nhap     | Đăng nhập (tài khoản SUPER_ADMIN từ `.env`) |

### Đăng nhập & phân quyền (GĐ3)

- Trình duyệt gọi API qua `http://localhost:3000/api/v1/*` (Next rewrite sang `API_INTERNAL_URL`), nên cookie phiên là first-party.
- Access token (15 phút) chỉ nằm trong bộ nhớ; refresh token ở cookie httpOnly `yd_rt`, tự xoay vòng. Cookie có cờ `Secure` – trình duyệt chấp nhận trên `http://localhost`; nếu truy cập dev qua IP/host khác bằng http, đặt `AUTH_COOKIE_SECURE=false` (production bắt buộc `true`).
- Quên mật khẩu ở dev: link đặt lại được **in ra log của API** (`MAIL_TRANSPORT=console`).
- Phân quyền: `docs/RBAC_DESIGN.md`; bảng endpoint ↔ quyền sinh tự động: `docs/ENDPOINT_PERMISSIONS.md`.
- Nếu `next dev` báo `ENOSPC` (hết file watcher): `sudo sysctl fs.inotify.max_user_watches=524288`.

## Lệnh

| Lệnh                                   | Tác dụng                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`                             | Chạy tất cả ở chế độ dev                                                   |
| `pnpm build`                           | Build shared → api → web                                                   |
| `pnpm lint`                            | ESLint toàn repo                                                           |
| `pnpm typecheck`                       | Kiểm tra kiểu TypeScript                                                   |
| `pnpm test`                            | Unit test (Vitest)                                                         |
| `pnpm --filter @yduoc/api test:e2e`    | Integration test API trên Postgres/Redis thật (Testcontainers, cần Docker) |
| `pnpm --filter @yduoc/api db:migrate`  | Áp dụng migration                                                          |
| `pnpm --filter @yduoc/api db:seed`     | Seed idempotent (chạy lại không nhân bản)                                  |
| `pnpm --filter @yduoc/api db:reset`    | Xóa sạch DB, migrate, seed (không chạy được khi `NODE_ENV=production`)     |
| `pnpm --filter @yduoc/api db:generate` | Sinh migration từ Drizzle schema                                           |
| `pnpm format`                          | Prettier                                                                   |
| `pnpm db:up` / `db:down` / `db:logs`   | Quản lý Postgres + Redis                                                   |

## Quy trình phát triển

Dự án làm theo giai đoạn (xem `prompt/README.md` và `docs/ROADMAP.md`). Luật làm việc nằm ở [`CLAUDE.md`](./CLAUDE.md), giả định nằm ở [`docs/ASSUMPTIONS.md`](./docs/ASSUMPTIONS.md).

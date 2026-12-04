# ROADMAP

> Làm tuần tự, **không nhảy giai đoạn**. Cuối mỗi giai đoạn: `pnpm lint && pnpm typecheck && pnpm build && pnpm test` xanh → tick checklist → ghi giả định / nợ kỹ thuật → commit → báo cáo → dừng chờ review.
> Ký hiệu: `[x]` xong · `[ ]` chưa · `[~]` làm một phần (ghi lý do).

## Tổng quan

| GĐ  | Tên                                   | Trạng thái           | Commit                                           |
| --- | ------------------------------------- | -------------------- | ------------------------------------------------ |
| 0   | INIT – khung project                  | ✅ Xong              | `chore: init project skeleton`                   |
| 1   | Phân tích và thiết kế                 | ✅ Xong              | `docs(phase-1): system design`                   |
| 2   | Database và Backend API lõi           | ✅ Xong (chờ review) | `feat(phase-2): database & core api`             |
| 3   | Authentication và RBAC                | ✅ Xong (chờ review) | `feat(phase-3): auth & rbac`                     |
| 4   | Public Website                        | ⏳                   | `feat(phase-4): public website`                  |
| 5   | Tra cứu và tích hợp dữ liệu           | ⏳                   | `feat(phase-5): search & data integration`       |
| 6   | Admin Dashboard                       | ⏳                   | `feat(phase-6): admin dashboard`                 |
| 7   | UI/UX, animation, responsive, SEO     | ⏳                   | `feat(phase-7): ui/ux polish, seo & performance` |
| 8   | Kiểm thử, sửa lỗi, tối ưu, nghiệm thu | ⏳                   | `chore(phase-8): testing & release prep`         |

---

## GĐ0 – INIT ✅

- [x] Monorepo pnpm: `apps/web`, `apps/api`, `packages/shared`, `docs`
- [x] docker-compose Postgres 17 (unaccent, pg_trgm) + Redis 7
- [x] TS strict, ESLint, Prettier, Vitest, `.editorconfig`, scripts root
- [x] `CLAUDE.md`, `README.md`, `docs/ASSUMPTIONS.md`
- [x] API `/api/v1/health`, Swagger, CORS; web trang tạm hiển thị trạng thái API
- [~] `docker compose up -d` **chưa kiểm chứng trên máy dev**: user chưa có quyền Docker (xem Nợ kỹ thuật)

## GĐ1 – Thiết kế ✅

- [x] PROJECT_OVERVIEW, SYSTEM_ARCHITECTURE, DATABASE_DESIGN, API_DOCUMENTATION, RBAC_DESIGN, UI_UX_GUIDELINE, TESTING_PLAN
- [x] ROADMAP, ASSUMPTIONS
- [ ] Chủ dự án review và trả lời câu hỏi mở (ASSUMPTIONS §Câu hỏi mở)

---

## GĐ2 – Database và Backend API lõi ✅

**Đọc trước**: DATABASE_DESIGN, API_DOCUMENTATION, SYSTEM_ARCHITECTURE.

### 2.1 Hạ tầng

- [x] Đọc tài liệu Nest 12 (`@nestjs/drizzle`, `@nestjs/storage`, validation Standard Schema); chốt thư viện, ghi ASSUMPTIONS
- [x] Module `config` mở rộng (DATABASE_URL, REDIS_URL, UPLOAD_DIR, SEED_*, …) validate bằng Zod — _Tiêu chí_: thiếu biến bắt buộc → app không khởi động, thông báo rõ
- [x] Module `database` (Drizzle, transaction helper), `redis`
- [x] `common`: `AppException`, error codes, `AllExceptionsFilter`, request id, logger pino (redact), phân trang, `ZodValidationPipe`, `slugifyVi`, `normalizeVi`, sanitize HTML
- [x] Decorator `@Public()`, `@RequirePermissions()` (hook sẵn; guard thật ở GĐ3 – tạm thời guard **cho phép** nhưng log cảnh báo ở dev, **chặn mọi endpoint ghi ở production** cho tới GĐ3)
- [x] `/health/ready` kiểm tra DB + Redis — _Tiêu chí_: 503 khi một trong hai lỗi

### 2.2 Schema và migration

- [x] Enum dùng chung trong `@yduoc/shared/enums.ts`
- [x] Drizzle schema cho toàn bộ bảng trong DATABASE_DESIGN §4
- [x] Migration SQL viết tay: extension, `immutable_unaccent`, `vi_normalize`, `set_updated_at` + trigger, `refresh_product_search`, CHECK provenance, partial unique index, GIN trigram
- [x] Script `db:generate`, `db:migrate`, `db:seed`, `db:reset` — _Tiêu chí_: `db:reset` chạy sạch trên DB trống, chạy lại lần 2 không lỗi

### 2.3 Seed

- [x] Roles, permissions, role_permissions theo `ROLE_DEFAULTS` (RBAC_DESIGN §4)
- [x] SUPER_ADMIN từ env; demo users khi `SEED_DEMO_USERS=true`
- [x] Lookup: quốc gia ISO, dạng bào chế, đường dùng
- [x] Dữ liệu `[MẪU]`: danh mục, nhà sản xuất, hoạt chất (tên giả định, xem P-20), bệnh lý, ~20 sản phẩm, ~6 bài viết, data source mẫu — _Tiêu chí_: test DB-04 pass (không thông tin y khoa bịa)

### 2.4 API

- [x] Module: categories, manufacturers, ingredients, diseases, products (+facts, ingredients, diseases, images, references), lookups, articles, article-categories, data-sources, media, favorites (API), users (cơ bản)
- [x] Public endpoints (API_DOCUMENTATION §6, trừ search/analytics) — _Tiêu chí_: chỉ PUBLISHED + chưa xóa mềm
- [x] Admin CRUD + soft delete/restore + đổi trạng thái hiển thị (API_DOCUMENTATION §9.1, 9.3, 9.4, 9.5) — workflow submit/approve đầy đủ để GĐ3
- [x] Upload ảnh: magic bytes, whitelist, ≤ 5 MB, `sharp` re-encode + biến thể WebP, `StorageService` local
- [x] Swagger hiển thị đủ endpoint (schema từ Zod)

### 2.5 Test & kết thúc

- [x] Unit: service quan trọng, helper
- [x] Integration (Testcontainers): CRUD từng resource, DB-01…DB-04, API-01…API-06, MED-01/02, HLT-01
- [x] Cập nhật API_DOCUMENTATION nếu sai khác; ROADMAP; commit; báo cáo

**Kết quả**: 66 path / 96 operation trên Swagger; 44 unit test + 36 integration test (Testcontainers) xanh. Sai khác so với thiết kế: API_DOCUMENTATION §0. Giả định mới: ASSUMPTIONS P-20…P-30.

**DoD**: migrate + seed sạch · mọi endpoint (trừ auth/search) chạy và có trên Swagger · integration CRUD pass · không dữ liệu y dược bịa.

---

## GĐ3 – Authentication và RBAC ✅

**Đọc trước**: RBAC_DESIGN, API_DOCUMENTATION §5, §8, §9.6.

### Backend

- [x] Đăng ký, đăng nhập, refresh (rotate + phát hiện dùng lại), logout, logout-all, đổi mật khẩu, quên/đặt lại mật khẩu (`MailService` dev log console)
- [x] Argon2id, chính sách mật khẩu (Zod dùng chung FE/BE)
- [x] Khóa tạm đăng nhập sai (Redis), thông báo chung
- [x] `token_version`, khóa tài khoản vô hiệu token cũ
- [x] `JwtAuthGuard` + `PermissionsGuard` global, deny-by-default; cache permission Redis
- [x] Luật chống nâng quyền (RBAC_DESIGN §4.1) trong users/roles service
- [x] Workflow DRAFT → PENDING_REVIEW → PUBLISHED/REJECTED, revision snapshot + diff, four-eyes
- [x] Audit log cho mọi hành động RBAC_DESIGN §6, ghi trong transaction
- [x] API users/roles/permissions/audit-logs (admin)

### Frontend nền tảng

- [x] `api-client` với refresh tự động khi 401 + hàng đợi request
- [x] `AuthProvider`, `useAuth`, `usePermission`, `<Can>`
- [x] `proxy.ts` chặn `/admin/*`, `/tai-khoan/*` khi chưa đăng nhập; thiếu quyền → màn hình 403 phía client (`SessionGate`, thay `forbidden()` – P-37)
- [x] Cài shadcn/ui, RHF, Zod, TanStack Query (lần đầu dùng)
- [x] Trang đăng nhập, đăng ký, quên mật khẩu, đặt lại mật khẩu; `/tai-khoan` tối thiểu (hồ sơ, đổi mật khẩu, đăng xuất / đăng xuất mọi thiết bị); `/admin` cổng vào

### Test

- [x] AU-01…AU-10, RB-01 (ma trận tự sinh), RB-02 (quét route), RB-03…RB-06, WF-01…WF-05, AL-01

**Kết quả**: 9 file / 62 integration test (Testcontainers) xanh, gồm `auth.e2e-spec.ts` (AU-01…AU-10), `rbac.e2e-spec.ts` (RB-01 ma trận role × endpoint sinh từ `ROLE_DEFAULTS`, RB-02 quét route + sinh `docs/ENDPOINT_PERMISSIONS.md`, RB-03…RB-06), `workflow.e2e-spec.ts` (WF-01…WF-05, AL-01). Danh sách endpoint ghi + guard: `docs/ENDPOINT_PERMISSIONS.md`. Giả định mới: ASSUMPTIONS P-31…P-43.

**DoD**: toàn bộ test phân quyền pass · danh sách endpoint ghi + guard tương ứng (đính kèm báo cáo) · RBAC_DESIGN cập nhật nếu đổi.

---

## GĐ4 – Public Website

**Đọc trước**: UI_UX_GUIDELINE, API_DOCUMENTATION §6, §8.

- [ ] Design tokens (light/dark) vào `globals.css`; primitives shadcn theo token
- [ ] Component: common (§5.2), medical (§5.3), domain (§5.4)
- [ ] Layout: header (sticky, đổi nền khi cuộn), drawer mobile, footer, breadcrumb
- [ ] Trang chủ (section ẩn khi không có dữ liệu)
- [ ] Danh mục (cây + danh sách sản phẩm, phân trang)
- [ ] Chi tiết sản phẩm: gallery, header, 10 tab (accordion mobile), "Chưa có thông tin", nguồn + badge từng section, disclaimer, banner mẫu, sản phẩm liên quan
- [ ] Hoạt chất (list + detail), Bệnh lý (list + detail, không khuyến nghị điều trị)
- [ ] Kiến thức: danh sách theo chuyên mục, chi tiết bài (mục lục, bài liên quan, HTML sanitized)
- [ ] Giới thiệu, Liên hệ (API `/contact` + honeypot + rate limit)
- [ ] Hồ sơ (sửa thông tin, đổi mật khẩu), Yêu thích (optimistic update)
- [ ] `/tra-cuu?q=` kết quả cơ bản (đầy đủ ở GĐ5)
- [ ] Analytics: beacon lượt xem + job flush Redis → `page_view_daily`
- [ ] 404, 500, 403 tùy chỉnh
- [ ] Revalidate cache: Route Handler `/api/revalidate` + API gọi sau khi xuất bản
- [ ] Test WEB-01…WEB-07

**DoD**: mọi trang chạy bằng dữ liệu API, không lỗi console · hiển thị đúng 375/768/1280/1536 · không nút/link chết · báo cáo kèm danh sách route.

---

## GĐ5 – Tra cứu và tích hợp dữ liệu

**Đọc trước**: DATABASE_DESIGN §5, API_DOCUMENTATION §7.

- [ ] `normalizeVi` JS ↔ `vi_normalize` SQL đồng nhất (SH-02)
- [ ] `/search/products`: xếp hạng, bộ lọc, facet count, sort, phân trang, giới hạn, `statement_timeout`
- [ ] `/search/suggest` (cache Redis, < 150ms), `/search/all`
- [ ] `search_logs` (không dữ liệu cá nhân), job dọn 180 ngày
- [ ] Script benchmark sinh 10.000 sản phẩm vào DB riêng; `EXPLAIN ANALYZE`; k6 p95 — _Tiêu chí_: p95 < 300ms
- [ ] Trang `/tra-cuu`: autocomplete (debounce, bàn phím, highlight), sidebar/drawer bộ lọc + facet count, chip, xóa tất cả, URL sync, kết quả "Tìm thấy N…", skeleton, empty state gợi ý, lưới/danh sách
- [ ] Module data_sources hoàn chỉnh, UI phân biệt 4 trạng thái xác minh
- [ ] Pipeline import CSV/JSON (CLI `pnpm --filter @yduoc/api import <file>`): validate, chống trùng (mã / số đăng ký / tên + NSX), báo lỗi từng dòng, mặc định PENDING — dùng lại ở GĐ6
- [ ] `docs/DATA_SOURCES.md`: nguồn công khai tiềm năng + điều kiện pháp lý. **Không crawl/sinh dữ liệu khi chưa được đồng ý**
- [ ] Test SR-01…SR-11, IM-01, IM-02

**DoD**: "paracetamol", "Paracetamol", "paracetamon", "thuoc ha sot" ra kết quả hợp lý · lọc/sort/phân trang/URL sync chạy, có integration test · p95 < 300ms trên 10.000 bản ghi (số liệu trong báo cáo).

---

## GĐ6 – Admin Dashboard

**Đọc trước**: RBAC_DESIGN, UI_UX_GUIDELINE §5.5, §6.2.

- [ ] `AdminShell`: sidebar thu gọn (lưu trạng thái), topbar, drawer mobile, menu theo permission
- [ ] Component: DataTable, FormSection, ConfirmDialog, ImageUploader, RichTextEditor (TipTap, sanitize), SourcePicker, StatusBadge, DiffViewer, UnsavedChangesGuard
- [ ] Dashboard: thẻ thống kê, sản phẩm mới, hoạt động gần đây, biểu đồ (chỉ khi có dữ liệu thật)
- [ ] Sản phẩm: list/filter, form 10 nhóm + nguồn từng fact, ảnh, xóa mềm/khôi phục, ẩn/hiện, gửi duyệt
- [ ] Import Excel (template, preview, lỗi theo dòng, xác nhận) + Export theo bộ lọc
- [ ] Hàng đợi kiểm duyệt: diff, duyệt/từ chối kèm lý do, đặt trạng thái xác minh từng fact
- [ ] Danh mục (cây, kéo thả, chặn xóa khi còn sản phẩm), Nhà sản xuất, Hoạt chất, Bệnh lý, Nguồn dữ liệu, Lookup
- [ ] Bài viết: editor, ảnh, chuyên mục, SEO + preview Google, nháp/gửi duyệt/xuất bản/hẹn giờ
- [ ] Người dùng: list, tạo, sửa, khóa/mở, gán role, lịch sử hoạt động
- [ ] Vai trò & quyền (SUPER_ADMIN): ma trận role × permission, tạo role
- [ ] Audit log: lọc theo user/hành động/resource/thời gian
- [ ] Liên hệ: danh sách, đổi trạng thái
- [ ] UX: toast, xác nhận thao tác nguy hiểm, cảnh báo rời form, validate inline, giữ bộ lọc
- [ ] Test AD-01…AD-08

**DoD**: đăng nhập từng role thấy đúng menu/quyền, gọi API vượt quyền bị 403 · luồng EDITOR → PHARMACIST → public chạy · import báo lỗi đúng dòng, export mở được trong Excel.

---

## GĐ7 – UI/UX, animation, responsive, SEO

**Đọc trước**: UI_UX_GUIDELINE.

- [ ] Rà soát UI từng trang (danh sách vấn đề → sửa); ảnh chụp Playwright 4 viewport
- [ ] Animation theo §7 (Framer Motion, `MotionConfig reducedMotion="user"`)
- [ ] Dark mode không nháy, lưu lựa chọn, kiểm tra tương phản
- [ ] Accessibility: bàn phím, focus, aria, axe 0 lỗi serious/critical
- [ ] SEO: metadata động, canonical, OG/Twitter, JSON-LD (chỉ dữ liệu VERIFIED), sitemap động (loại `is_sample`/DRAFT), robots, slug redirect 301
- [ ] Hiệu năng: next/image, dynamic import (editor, chart), Cache-Control API public, Redis hot query, revalidate
- [ ] Lighthouse mobile 3 trang chính, ghi số liệu
- [ ] Test UX-01…UX-04, SEO-01…SEO-04, PF-01

**DoD**: danh sách vấn đề UI đã sửa · Lighthouse đạt hoặc giải thích · UI_UX_GUIDELINE cập nhật nếu đổi.

---

## GĐ8 – Kiểm thử, sửa lỗi, tối ưu, nghiệm thu

**Đọc trước**: TESTING_PLAN.

- [ ] Bổ sung test còn thiếu theo TESTING_PLAN; E2E §3
- [ ] Bảo mật SEC-01…SEC-09; CSP, HSTS
- [ ] Load test k6 (search, chi tiết): p50/p95/throughput
- [ ] Rà soát dữ liệu y dược toàn bộ seed/fixture/nội dung mặc định
- [ ] Dockerfile web/api, `docker-compose.prod.yml`, tách quyền DB (audit append-only)
- [ ] GitHub Actions: lint, typecheck, unit, integration, build, e2e
- [ ] README đầy đủ (biến môi trường từng biến, tài khoản demo từ env), `docs/TEST_REPORT.md`, `CHANGELOG.md`
- [ ] Cài đặt từ đầu trên máy sạch theo README

**DoD**: checklist nghiệm thu cuối trong `prompt/08_TESTING_RELEASE.md` §5 đều đạt.

---

## Nợ kỹ thuật

| #     | Mô tả                                                                                                                                                             | Phát sinh | Xử lý dự kiến                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------ |
| TD-1  | ~~User `bmc` chưa thuộc nhóm `docker`~~ – **đã xử lý ở GĐ2** (đã thêm vào nhóm `docker`; shell cũ cần `sg docker -c "…"` hoặc đăng nhập lại)                      | INIT      | ✅ GĐ2                                                                         |
| TD-2  | Cảnh báo peer dependency: một số plugin của `eslint-config-next` khai báo `eslint ≤ 9`, repo dùng ESLint 10 (theo template Next 16.5). Lint hiện chạy bình thường | INIT      | Theo dõi khi nâng cấp                                                          |
| TD-3  | Máy dev đang dùng Node 20.20; `testcontainers@12` cần Node ≥ 22.19 (undici 8) nên tạm ghim `testcontainers@11`                                                    | GĐ2       | Nâng Node lên 22/24 LTS (cập nhật `.nvmrc`, `engines`) rồi nâng testcontainers |
| TD-4  | ~~Chưa có luồng gửi duyệt / duyệt / xuất bản: `published_at` chỉ do seed đặt; integration test đặt `PUBLISHED` bằng SQL. Sửa bản `PUBLISHED` trả 409~~            | GĐ2       | ✅ GĐ3                                                                         |
| TD-5  | Xóa mềm media giữ file vật lý; chưa có job dọn file mồ côi                                                                                                        | GĐ2       | GĐ8                                                                            |
| TD-6  | ~~`/me/favorites` luôn 401 vì chưa có đăng nhập~~                                                                                                                 | GĐ2       | ✅ GĐ3                                                                         |
| TD-7  | Rate limit: **đã có** cho endpoint nhận thông tin đăng nhập (GĐ3, P-39); chưa có rate limit chung cho toàn API (API_DOCUMENTATION §1)                             | GĐ2       | GĐ8                                                                            |
| TD-8  | `ArticleCategoriesService` và `MediaService` truy vấn DB trực tiếp (chưa tách repository riêng như các module khác)                                               | GĐ2       | Tách khi GĐ6 mở rộng màn quản trị                                              |
| TD-9  | Mã sản phẩm tự sinh `SP-000001` dựa trên `count + 1`; tạo đồng thời có thể trùng → unique index chặn và trả 409, người dùng thử lại                               | GĐ2       | Chuyển sang sequence Postgres nếu cần                                          |
| TD-10 | `MailService` chỉ có bản console; chưa gửi email thật (SMTP)                                                                                                      | GĐ3       | Khi có Q-5                                                                     |
| TD-11 | Chưa có job dọn `refresh_tokens` / `password_reset_tokens` hết hạn                                                                                                | GĐ3       | GĐ8                                                                            |
| TD-12 | Theme shadcn/ui mới gán token màu chính (UI_UX_GUIDELINE §2); chưa có chuyển dark mode thủ công, surface/gradient/màu trạng thái xác minh                         | GĐ3       | GĐ4/GĐ7                                                                        |
| TD-13 | `next dev` trên máy dev báo `ENOSPC` (hết inotify watcher) – cần tăng `fs.inotify.max_user_watches` (vd. 524288)                                                  | GĐ3       | Cấu hình máy dev                                                               |

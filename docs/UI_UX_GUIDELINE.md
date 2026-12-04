# UI/UX GUIDELINE

> Tài liệu Giai đoạn 1. Áp dụng từ GĐ4 (design system), hoàn thiện ở GĐ7. Phong cách **Medical Technology**: sạch, đáng tin, nhiều khoảng trắng, xanh dương / xanh lá / trắng, gradient nhẹ, bo góc, shadow tinh tế.

## 1. Nguyên tắc thiết kế

1. **Rõ ràng trước, đẹp sau**: thông tin y dược phải dễ đọc, dễ quét. Không trang trí làm giảm khả năng đọc.
2. **Minh bạch độ tin cậy**: trạng thái xác minh, nguồn, ngày cập nhật luôn nhìn thấy được, không giấu trong tooltip.
3. **Không giả vờ có dữ liệu**: section rỗng → ẩn hoặc empty state; trường trống → "Chưa có thông tin".
4. **Mobile-first**: thiết kế cho 375px trước, mở rộng dần.
5. **Nhất quán**: chỉ dùng token và component trong tài liệu này.

## 2. Design tokens

Tokens khai báo bằng CSS variables (`apps/web/src/app/globals.css`) và ánh xạ vào Tailwind 4 qua `@theme inline`. Tên token ngữ nghĩa theo quy ước shadcn/ui.

### 2.1 Bảng màu gốc

**Brand blue (primary)**

| 50        | 100       | 200       | 300       | 400       | 500       | 600       | 700       | 800       | 900       | 950       |
| --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- |
| `#EEF6FF` | `#D9EAFF` | `#B6D6FF` | `#84BAFB` | `#4F97F2` | `#2477E0` | `#155FC0` | `#134C9A` | `#153F7C` | `#173766` | `#0F2343` |

**Medical green (secondary)**

| 50        | 100       | 200       | 300       | 400       | 500       | 600       | 700       | 800       | 900       | 950       |
| --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- |
| `#ECFDF5` | `#D1FAE5` | `#A7F3D0` | `#6EE7B7` | `#34D399` | `#10B981` | `#059669` | `#047857` | `#065F46` | `#064E3B` | `#022C22` |

**Neutral (slate)**: `50 #F8FAFC` · `100 #F1F5F9` · `200 #E2E8F0` · `300 #CBD5E1` · `400 #94A3B8` · `500 #64748B` · `600 #475569` · `700 #334155` · `800 #1E293B` · `900 #0F172A` · `950 #020617`.

**Trạng thái**: success `#047857`, warning `#B45309`, danger `#B91C1C`, info `#155FC0`, violet `#6D28D9`.

### 2.2 Token ngữ nghĩa (light / dark)

| Token                      | Light                                               | Dark                                                | Dùng cho                      |
| -------------------------- | --------------------------------------------------- | --------------------------------------------------- | ----------------------------- |
| `--background`             | `#FFFFFF`                                           | `#0B1220`                                           | Nền trang                     |
| `--foreground`             | `#0F172A`                                           | `#E2E8F0`                                           | Chữ chính                     |
| `--surface`                | `#F5F8FC`                                           | `#0F1829`                                           | Nền section xen kẽ            |
| `--card`                   | `#FFFFFF`                                           | `#131D33`                                           | Card, panel                   |
| `--card-foreground`        | `#0F172A`                                           | `#E2E8F0`                                           |                               |
| `--muted`                  | `#F1F5F9`                                           | `#1A2540`                                           | Nền phụ, skeleton             |
| `--muted-foreground`       | `#475569`                                           | `#94A3B8`                                           | Chữ phụ (tương phản ≥ 4.5:1)  |
| `--border`                 | `#E2E8F0`                                           | `#22304D`                                           | Viền                          |
| `--input`                  | `#CBD5E1`                                           | `#2B3A5C`                                           | Viền input                    |
| `--ring`                   | `#2477E0`                                           | `#4F97F2`                                           | Focus ring                    |
| `--primary`                | `#155FC0`                                           | `#4F97F2`                                           | Nút chính, link               |
| `--primary-foreground`     | `#FFFFFF`                                           | `#0B1220`                                           |                               |
| `--secondary`              | `#047857`                                           | `#34D399`                                           | Nút/nhấn phụ (xanh lá)        |
| `--secondary-foreground`   | `#FFFFFF`                                           | `#022C22`                                           |                               |
| `--accent`                 | `#EEF6FF`                                           | `#173766`                                           | Hover nhẹ, nền chip đang chọn |
| `--accent-foreground`      | `#134C9A`                                           | `#D9EAFF`                                           |                               |
| `--destructive`            | `#B91C1C`                                           | `#F87171`                                           | Xóa, lỗi                      |
| `--destructive-foreground` | `#FFFFFF`                                           | `#1F0A0A`                                           |                               |
| `--warning`                | `#B45309`                                           | `#FBBF24`                                           |                               |
| `--success`                | `#047857`                                           | `#34D399`                                           |                               |
| `--hero-gradient`          | `linear-gradient(135deg, #EEF6FF 0%, #ECFDF5 100%)` | `linear-gradient(135deg, #0F2343 0%, #022C22 100%)` | Hero, banner                  |

Mọi cặp chữ/nền dùng cho văn bản phải đạt **WCAG AA** (≥ 4.5:1 chữ thường, ≥ 3:1 chữ ≥ 18.66px đậm / 24px). Ví dụ: `#155FC0` trên trắng ≈ 6.1:1; `#047857` trên trắng ≈ 5.5:1. **Không** dùng `#10B981`/`#059669` làm nền cho chữ trắng cỡ thường.

### 2.3 Màu trạng thái xác minh (không chỉ dựa vào màu: luôn có icon + chữ)

| Trạng thái         | Nhãn                | Icon (lucide) | Light (chữ / nền / viền)          | Dark (chữ / nền)      |
| ------------------ | ------------------- | ------------- | --------------------------------- | --------------------- |
| `VERIFIED`         | Đã xác minh         | `ShieldCheck` | `#047857` / `#ECFDF5` / `#A7F3D0` | `#6EE7B7` / `#064E3B` |
| `PENDING`          | Chờ xác minh        | `Clock`       | `#B45309` / `#FFFBEB` / `#FDE68A` | `#FCD34D` / `#451A03` |
| `REFERENCE`        | Tham khảo           | `BookOpen`    | `#134C9A` / `#EEF6FF` / `#B6D6FF` | `#B6D6FF` / `#173766` |
| `USER_CONTRIBUTED` | Người dùng đóng góp | `Users`       | `#6D28D9` / `#F5F3FF` / `#DDD6FE` | `#C4B5FD` / `#2E1065` |

Trạng thái nội dung (admin, `StatusBadge`): DRAFT slate, PENDING_REVIEW amber, PUBLISHED green, REJECTED red, ARCHIVED neutral có gạch.

Badge kê đơn: `RX` – "Thuốc kê đơn" (đỏ đậm `#B91C1C` viền, nền `#FEF2F2`); `OTC` – "Không kê đơn" (xanh lá); `UNKNOWN` – không hiển thị badge, tab Tổng quan ghi "Chưa có thông tin".

Banner dữ liệu mẫu: nền `#FFFBEB`, viền trái 4px `#B45309`, icon `FlaskConical`, chữ "Dữ liệu mẫu – không dùng cho mục đích y khoa".

## 3. Typography

- Font: **Be Vietnam Pro** (`next/font/google`, subset `latin` + `vietnamese`, weight 400/500/600/700, `display: swap`). Fallback `ui-sans-serif, system-ui`.
- Mono (mã sản phẩm, số đăng ký): `ui-monospace, SFMono-Regular, Menlo, monospace`, `tabular-nums`.

| Token     | Size / line-height    | Weight  | Dùng                                                  |
| --------- | --------------------- | ------- | ----------------------------------------------------- |
| `display` | 48/56 (mobile 36/44)  | 700     | Hero                                                  |
| `h1`      | 36/44 (mobile 30/38)  | 700     | Tiêu đề trang                                         |
| `h2`      | 28/36 (mobile 24/32)  | 600     | Section                                               |
| `h3`      | 22/30                 | 600     | Card lớn, tab                                         |
| `h4`      | 18/28                 | 600     | Tiêu đề nhỏ                                           |
| `body-lg` | 18/30                 | 400     | Lead                                                  |
| `body`    | 16/26                 | 400     | Mặc định – **không nhỏ hơn 16px cho nội dung y khoa** |
| `prose`   | 17/30, max-width 72ch | 400     | Nội dung bài viết, fact                               |
| `sm`      | 14/20                 | 400/500 | Meta, nhãn                                            |
| `xs`      | 12/16                 | 500     | Badge, caption (không dùng cho nội dung)              |

Letter-spacing tiêu đề `-0.01em`. Không viết hoa toàn bộ trừ nhãn nhỏ (eyebrow).

## 4. Spacing, radius, shadow, breakpoint

- **Spacing**: thang 4px của Tailwind (`1` = 4px). Khoảng cách section public: `py-12` mobile / `py-20` desktop. Gutter container: `px-4` → `sm:px-6` → `lg:px-8`. Khoảng cách trong card: `p-4` / `md:p-6`.
- **Container**: public `max-w-7xl` (1280px); nội dung đọc `max-w-3xl`; admin full width, nội dung form `max-w-4xl`.
- **Radius**: `--radius-sm 6px` (badge, input nhỏ), `--radius-md 10px` (button, input), `--radius-lg 14px` (card), `--radius-xl 20px` (hero, modal), `full` (chip, avatar).
- **Shadow** (light; dark dùng viền thay shadow):

| Token       | Giá trị                                                                             |
| ----------- | ----------------------------------------------------------------------------------- |
| `shadow-xs` | `0 1px 2px rgb(15 23 42 / 0.05)`                                                    |
| `shadow-sm` | `0 1px 3px rgb(15 23 42 / 0.08), 0 1px 2px rgb(15 23 42 / 0.04)`                    |
| `shadow-md` | `0 6px 16px -4px rgb(15 23 42 / 0.10), 0 2px 4px rgb(15 23 42 / 0.04)`              |
| `shadow-lg` | `0 16px 32px -8px rgb(21 95 192 / 0.16)` (ánh xanh, dùng cho hover card / dropdown) |
| `focus`     | `0 0 0 3px rgb(36 119 224 / 0.35)`                                                  |

- **Breakpoints** (Tailwind mặc định): `sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`. Kiểm thử bắt buộc ở **375, 768, 1280, 1536**.
- **Z-index**: header 40, dropdown 50, drawer/modal 60, toast 70.

## 5. Component dùng chung

### 5.1 Primitives (`components/ui`, shadcn/ui tùy biến theo token)

Button (variants: `primary`, `secondary`, `outline`, `ghost`, `destructive`, `link`; sizes `sm 36px`, `md 40px`, `lg 48px`; trạng thái loading có spinner + `aria-busy`), Input, Textarea, Select, Combobox, Checkbox, RadioGroup, Switch, Label, Form (RHF), Card, Badge, Tabs, Accordion, Dialog, Drawer (Sheet), DropdownMenu, Popover, Tooltip, Toast (sonner), Skeleton, Separator, Avatar, Breadcrumb, Pagination, Table, ScrollArea.

### 5.2 Common (`components/common`)

`EmptyState` (icon, tiêu đề, mô tả, hành động tùy chọn), `ErrorState` (thông báo + nút "Thử lại" gọi lại query thật), `PageHeader`, `SectionHeader`, `LoadingSkeletons` (theo trang), `ResponsiveImage` (next/image + placeholder), `ThemeToggle`, `CopyButton`.

### 5.3 Medical (`components/medical`)

| Component           | Mô tả                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `VerificationBadge` | Badge theo §2.3; prop `status`, `size`; tooltip mô tả ý nghĩa                                                         |
| `SourceCitation`    | Tên nguồn, đơn vị, link (mở tab mới, `rel="noopener noreferrer nofollow"`), ngày truy cập, người duyệt, ngày duyệt    |
| `FactSection`       | Tiêu đề + `VerificationBadge` + nội dung HTML (sanitized) hoặc "Chưa có thông tin" + `SourceCitation` + ngày cập nhật |
| `MedicalDisclaimer` | Khối cố định trên mọi trang sản phẩm, bệnh lý, bài viết, hoạt chất                                                    |
| `SampleDataBanner`  | Banner dữ liệu mẫu                                                                                                    |
| `PrescriptionBadge` | RX / OTC                                                                                                              |
| `RegistrationInfo`  | Số đăng ký, trạng thái, ngày; cảnh báo nếu hết hạn/thu hồi                                                            |

### 5.4 Domain

`ProductCard` (ảnh 4:3 hoặc placeholder icon theo loại, tên, hoạt chất, nhà sản xuất, badge loại + kê đơn + xác minh, nút yêu thích), `ProductListItem` (chế độ danh sách), `ArticleCard`, `CategoryTile`, `IngredientChip`, `SearchBar` (lớn/thu gọn, autocomplete), `FilterPanel`, `ActiveFilterChips`, `SortSelect`, `ViewToggle`, `FavoriteButton`.

### 5.5 Admin (`components/admin`)

`AdminShell` (sidebar thu gọn + topbar), `DataTable` (server-side pagination/sort/filter, chọn nhiều, bulk action, ẩn/hiện cột, lưu cấu hình vào localStorage), `FormSection`, `ConfirmDialog` (nhập lại tên cho thao tác xóa vĩnh viễn), `ImageUploader` (kéo thả, sắp xếp, chọn ảnh chính, tiến trình), `RichTextEditor` (TipTap, dynamic import), `SourcePicker` (chọn `data_source` + URL + ngày truy cập), `StatusBadge`, `DiffViewer` (so sánh revision), `StatCard`, `ChartCard` (Recharts, dynamic import), `UnsavedChangesGuard`.

## 6. Layout

### 6.1 Public

```
┌──────────────────────────────────────────────┐
│ Header (sticky): Logo · Menu · Search(thu gọn) · Theme · Đăng nhập/Avatar │
├──────────────────────────────────────────────┤
│ Breadcrumb (trừ trang chủ)                   │
│ Nội dung (container max-w-7xl)               │
├──────────────────────────────────────────────┤
│ Footer: giới thiệu · liên kết danh mục · kiến thức · liên hệ · disclaimer · © │
└──────────────────────────────────────────────┘
```

- Header cao 64px (mobile 56px); trong suốt trên hero, khi cuộn > 8px đổi sang nền `--background/90` + `backdrop-blur` + `shadow-sm`.
- Mobile: menu là Drawer từ trái; ô tìm kiếm mở overlay toàn màn hình.
- **Chi tiết sản phẩm**: desktop 2 cột (gallery 5/12 + thông tin 7/12), dưới là thanh tab dính (sticky) + nội dung; mục lục bên phải ở `xl`. Mobile: gallery trượt ngang, tab cuộn ngang hoặc accordion, nút yêu thích cố định dưới đáy.
- **Tra cứu**: desktop sidebar bộ lọc 280px trái + kết quả; mobile nút "Bộ lọc (n)" mở Drawer dưới, footer drawer có "Xóa tất cả" và "Xem N kết quả".

### 6.2 Admin

```
┌────────┬─────────────────────────────────────┐
│Sidebar │ Topbar: Breadcrumb · Tìm nhanh · Thông báo (số revision chờ) · Tài khoản │
│ 256px  ├─────────────────────────────────────┤
│ (72px  │ PageHeader: tiêu đề · hành động chính│
│ khi thu│ Nội dung: DataTable / Form sections │
│ gọn)   │                                     │
└────────┴─────────────────────────────────────┘
```

- Sidebar nhóm menu: Tổng quan · Nội dung (Sản phẩm, Hoạt chất, Bệnh lý, Bài viết) · Kiểm duyệt · Danh mục & tra cứu (Danh mục, Nhà sản xuất, Nguồn dữ liệu, Lookup) · Người dùng & phân quyền · Nhật ký · Liên hệ. Mục chỉ hiện khi có permission.
- Mobile/tablet < `lg`: sidebar thành Drawer; DataTable chuyển sang dạng card list.
- Admin mật độ thông tin cao hơn: body 14px trong bảng, nhưng form giữ 16px để tránh zoom trên iOS.

## 7. Animation

| Thuộc tính              | Quy tắc                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Thời lượng              | `fast 150ms` (hover, press), `base 200ms` (dropdown, tab, toast), `slow 300ms` (modal, drawer, reveal). Không vượt 400ms     |
| Easing                  | Vào: `cubic-bezier(0.2, 0, 0, 1)`; Ra: `cubic-bezier(0.4, 0, 1, 1)`; Spring (Framer) `stiffness 400, damping 32` cho drawer  |
| Thuộc tính được animate | Chỉ `transform`, `opacity` (và `box-shadow` cho hover card, `background-color` cho header)                                   |
| Reduced motion          | `prefers-reduced-motion: reduce` → tắt reveal, parallax, shimmer; giữ fade ≤ 150ms. Dùng `MotionConfig reducedMotion="user"` |

**Khi nào dùng**: header đổi nền khi cuộn; reveal khi cuộn (một lần, `y: 12px → 0`, opacity) cho section trang chủ; hover card nâng `-2px` + `shadow-lg`; button press `scale(0.98)`; modal/drawer enter-exit; chuyển tab (underline trượt `layoutId`); skeleton shimmer; toast trượt vào; chip bộ lọc thêm/bớt.

**Không dùng**: animation tự lặp gây xao nhãng trên trang thông tin y khoa, parallax mạnh, hiệu ứng trên nội dung fact, autoplay carousel (banner nếu có phải có nút dừng).

## 8. Trạng thái giao diện

| Trạng thái        | Quy tắc                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading           | Skeleton đúng hình dạng nội dung (không spinner toàn trang); dùng `loading.tsx` / `<Suspense>`; nút đang xử lý có spinner + disable                        |
| Empty             | `EmptyState` có icon, tiêu đề, gợi ý hành động (tra cứu: "Kiểm tra chính tả", "Bỏ bớt bộ lọc", gợi ý từ khóa phổ biến)                                     |
| Error             | `ErrorState` với thông điệp thân thiện + nút "Thử lại"; hiển thị `requestId` dạng nhỏ để báo lỗi; lỗi form hiển thị inline dưới field (`aria-describedby`) |
| Chưa có thông tin | Chữ `muted-foreground` nghiêng: "Chưa có thông tin", không ẩn section trong 10 tab sản phẩm                                                                |
| Không đủ quyền    | Trang `forbidden.tsx` 403; nút không đủ quyền: ẩn, hoặc disable kèm tooltip lý do                                                                          |
| Offline / timeout | Toast "Không kết nối được máy chủ" + giữ dữ liệu cũ (TanStack Query)                                                                                       |

## 9. Accessibility

- WCAG 2.2 AA. HTML ngữ nghĩa (`header`, `nav`, `main`, `footer`, heading theo thứ tự), `lang="vi"`.
- Điều hướng bàn phím đầy đủ; link "Bỏ qua tới nội dung"; focus ring `--ring` 2px + offset 2px, không bao giờ `outline: none` mà không thay thế.
- Tabs, Dialog, Drawer, Combobox (autocomplete) theo WAI-ARIA APG (Radix đảm bảo); autocomplete có `aria-activedescendant`, thông báo số kết quả qua `aria-live`.
- Ảnh có `alt` có nghĩa (ảnh sản phẩm: tên sản phẩm); ảnh trang trí `alt=""`.
- Vùng chạm tối thiểu 44×44px trên mobile.
- Form: `label` gắn với input, thông báo lỗi liên kết `aria-describedby`, không chỉ dùng màu để báo lỗi.
- Bảng admin có `caption` (ẩn trực quan), header `scope`.
- Dark mode: kiểm tra lại tương phản theo bảng token dark; chuyển đổi không nháy (script đặt class trước khi hydrate).

## 10. Nội dung và giọng văn

- Tiếng Việt chuẩn, trung tính, không cường điệu ("thần dược", "chữa khỏi"…).
- Không dùng câu mệnh lệnh mang tính điều trị ("Hãy dùng thuốc X"). Dùng "Theo tờ hướng dẫn sử dụng được công bố…".
- Ngày hiển thị `dd/MM/yyyy`; giờ 24h; múi giờ `Asia/Ho_Chi_Minh`.
- Disclaimer chuẩn: _"Thông tin trên trang chỉ mang tính tham khảo, không thay thế cho tư vấn, chẩn đoán hay chỉ định của bác sĩ, dược sĩ. Không tự ý sử dụng thuốc khi chưa có hướng dẫn của nhân viên y tế."_

# 07 – Giai đoạn 7: Hoàn thiện UI/UX, Animation, Responsive, SEO

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/UI_UX_GUIDELINE.md`. Mục tiêu: đạt chất lượng của sản phẩm thương mại.

## 1. Rà soát UI
- Duyệt từng trang public và admin, so với UI_UX_GUIDELINE.md: khoảng cách, typography, màu, căn lề, tính nhất quán component. Lập danh sách vấn đề rồi sửa.
- Chụp ảnh màn hình (Playwright) mỗi trang ở 375 / 768 / 1280 / 1536px để tự kiểm tra; sửa tràn ngang, chữ bị cắt, bảng admin trên mobile.

## 2. Animation (Framer Motion / CSS)
- Header đổi nền/shadow khi cuộn; chuyển trang mượt; reveal khi cuộn (một lần, nhẹ); hover card nâng nhẹ; button press feedback; modal/drawer có enter/exit; tab chuyển mượt; skeleton shimmer; toast.
- Thời lượng 150–300ms, chỉ animate `transform` và `opacity`, tôn trọng `prefers-reduced-motion`. Không hiệu ứng gây mất tập trung trên trang thông tin y khoa.

## 3. Dark mode
Theo tokens, chuyển đổi không nháy (no flash), lưu lựa chọn, kiểm tra độ tương phản.

## 4. Accessibility
Điều hướng bàn phím, focus ring rõ, aria cho tab/modal/autocomplete, alt ảnh, tương phản WCAG AA, label cho form.

## 5. SEO
- Metadata động cho sản phẩm, danh mục, hoạt chất, bệnh lý, bài viết: title, description, canonical, Open Graph, Twitter card.
- JSON-LD phù hợp (`Drug`/`Product`, `Article`, `BreadcrumbList`, `MedicalWebPage`), không khai báo thông tin chưa xác minh như thông tin đã xác minh.
- `sitemap.xml` động (chia nhỏ nếu nhiều URL), `robots.txt` (chặn `/admin`, `/api`), URL slug tiếng Việt không dấu, redirect 301 khi đổi slug.
- SSR/ISR cho trang public để bot đọc được nội dung.

## 6. Hiệu năng
- `next/image`, lazy load, kích thước ảnh responsive, WebP/AVIF.
- Code splitting / dynamic import cho editor, chart, thư viện nặng.
- Cache: HTTP cache header cho API public, Redis cho truy vấn nóng, revalidate khi admin cập nhật.
- Lighthouse mobile cho trang chủ, tra cứu, chi tiết sản phẩm: Performance ≥ 85, Accessibility ≥ 95, SEO ≥ 95; LCP < 2.5s, CLS < 0.1, INP < 200ms. Ghi kết quả vào báo cáo.

## Definition of Done
- [ ] Danh sách vấn đề UI đã sửa (đính kèm trong báo cáo).
- [ ] Điểm Lighthouse đạt mục tiêu hoặc giải thích lý do chưa đạt.
- [ ] Cập nhật UI_UX_GUIDELINE.md nếu có thay đổi, ROADMAP, commit `feat(phase-7): ui/ux polish, seo & performance`, báo cáo.

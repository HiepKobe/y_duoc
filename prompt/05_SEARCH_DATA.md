# 05 – Giai đoạn 5: Tra cứu và tích hợp dữ liệu

Đọc `CLAUDE.md`, `docs/ROADMAP.md`, `docs/DATABASE_DESIGN.md`, `docs/API_DOCUMENTATION.md`.
Đây là **chức năng quan trọng nhất** của hệ thống.

## Backend – Tìm kiếm
1. Tìm theo: tên thuốc, tên sản phẩm, tên thương mại, hoạt chất, thành phần, nhà sản xuất, nhóm thuốc, danh mục, công dụng, mã sản phẩm.
2. **Không dấu tiếng Việt**: chuẩn hóa cả dữ liệu và từ khóa (`unaccent` + lowercase, xử lý "đ/Đ"). Lưu cột đã chuẩn hóa hoặc generated column, có index.
3. **Gần đúng**: `pg_trgm` similarity cho lỗi gõ; kết hợp full-text cho cụm từ. Xếp hạng: khớp chính xác mã/tên > bắt đầu bằng > chứa > tương tự.
4. **Gợi ý khi gõ** `GET /api/v1/search/suggest?q=`: tối đa ~8 gợi ý, nhóm theo loại (sản phẩm, hoạt chất, bệnh lý, nhà sản xuất), phản hồi < 150ms, cache Redis ngắn hạn.
5. **Bộ lọc**: nhóm sản phẩm, danh mục, dạng bào chế, đường dùng, nhà sản xuất, xuất xứ, tình trạng lưu hành, kê đơn/không kê đơn. Trả kèm **facet count** cho từng giá trị lọc.
6. **Sắp xếp**: liên quan nhất, tên A–Z, mới cập nhật, xem nhiều.
7. Phân trang, tổng số kết quả. Giới hạn `pageSize`, độ dài từ khóa; chống truy vấn nặng.
8. Ghi `search_logs` (từ khóa đã chuẩn hóa, số kết quả, không lưu dữ liệu cá nhân) để thống kê từ khóa phổ biến và từ khóa không có kết quả.
9. Kiểm tra `EXPLAIN ANALYZE` cho truy vấn chính trên ít nhất 10.000 bản ghi (sinh dữ liệu tải giả lập riêng cho benchmark, không đưa vào seed hiển thị).

## Frontend – Trang tra cứu `/tra-cuu`
- Thanh tìm kiếm có autocomplete (debounce, điều hướng bằng bàn phím, highlight phần khớp).
- Sidebar bộ lọc (desktop) / drawer bộ lọc (mobile), hiển thị số lượng theo facet, chip bộ lọc đang chọn, nút xóa tất cả.
- **Đồng bộ trạng thái lên URL** (q, filters, sort, page) để chia sẻ link và back/forward đúng.
- Hiển thị "Tìm thấy N kết quả cho ...", skeleton khi tải, empty state có gợi ý (kiểm tra chính tả, bỏ bớt bộ lọc).
- Chế độ xem lưới / danh sách.

## Tích hợp dữ liệu và độ tin cậy
1. Module **data_sources**: tên nguồn, đơn vị cung cấp, URL, loại (chính thống / tham khảo / người dùng đóng góp), ngày cập nhật.
2. Mỗi thông tin quan trọng gắn nguồn + trạng thái xác minh; UI phân biệt rõ 4 trạng thái: Đã xác minh / Chờ xác minh / Tham khảo / Người dùng đóng góp.
3. Viết **pipeline import** (CLI hoặc job) nhận CSV/JSON có cấu trúc chuẩn: validate, chống trùng (theo mã sản phẩm / số đăng ký / tên + nhà sản xuất), báo cáo lỗi từng dòng, mặc định trạng thái PENDING. Pipeline này được Admin dùng lại ở GĐ6.
4. Ghi vào `docs/DATA_SOURCES.md`: các nguồn dữ liệu công khai có thể dùng (ví dụ cơ sở dữ liệu thuốc của cơ quan quản lý), điều kiện pháp lý/bản quyền cần kiểm tra trước khi import. **Không tự crawl hay sinh dữ liệu y dược** khi chưa được tôi đồng ý.

## Definition of Done
- [ ] Gõ "paracetamol", "Paracetamol", "paracetamon" (sai chính tả), "thuoc ha sot" (không dấu) đều ra kết quả hợp lý trên dữ liệu mẫu.
- [ ] Bộ lọc, sắp xếp, phân trang, URL sync hoạt động; test integration cho API search.
- [ ] Truy vấn search p95 < 300ms trên 10.000 bản ghi (ghi số liệu vào báo cáo).
- [ ] Cập nhật ROADMAP, commit `feat(phase-5): search & data integration`, báo cáo.

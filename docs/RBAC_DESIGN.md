# RBAC DESIGN

> Tài liệu Giai đoạn 1. Hiện thực ở GĐ3. Hằng số permission nằm trong `@yduoc/shared/permissions.ts`; DB là nguồn sự thật lúc chạy (thêm role/permission qua DB không cần sửa code).

## 1. Nguyên tắc

1. **Mặc định từ chối (deny by default)**: mọi endpoint dưới `/admin/*` và mọi endpoint ghi dữ liệu phải khai báo `@RequirePermissions(...)`. Thiếu khai báo thì guard trả 403, kèm test quét route để phát hiện.
2. **Backend quyết định**: FE ẩn nút (`<Can>`) chỉ là UX.
3. Permission dạng **`resource:action`**. User có quyền nếu **bất kỳ role nào** của họ có permission đó (hợp các role).
4. **Quyền trên dữ liệu của chính mình** (`*_own`) luôn lấy `userId` từ token, không nhận từ client.
5. **Tách nhiệm vụ**: người gửi duyệt không tự duyệt revision của chính mình (four-eyes), trừ khi bật cờ `ALLOW_SELF_REVIEW=true` cho môi trường dev.

## 2. Vai trò

| Code          | Tên                | Level | Mô tả                                                                                                                      |
| ------------- | ------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------- |
| `SUPER_ADMIN` | Quản trị tối cao   | 100   | Toàn quyền, quản lý vai trò và quyền                                                                                       |
| `ADMIN`       | Quản trị viên      | 80    | Quản lý dữ liệu, người dùng cấp thấp hơn; **không** xác minh chuyên môn                                                    |
| `PHARMACIST`  | Dược sĩ kiểm duyệt | 60    | Duyệt / từ chối nội dung chuyên môn, xác minh nguồn, xuất bản                                                              |
| `EDITOR`      | Biên tập viên      | 50    | Tạo, sửa, gửi duyệt nội dung; không tự xuất bản                                                                            |
| `USER`        | Người dùng         | 10    | Hồ sơ, yêu thích                                                                                                           |
| `GUEST`       | Khách              | 0     | Không có tài khoản; chỉ endpoint `@Public()`. **Không lưu trong `user_roles`**, có trong bảng `roles` để hiển thị ma trận. |

## 3. Danh sách permission

| Resource         | Permission                                                                                                                                       | Mô tả                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| dashboard        | `dashboard:read`                                                                                                                                 | Xem thống kê admin                                          |
| product          | `product:read`                                                                                                                                   | Xem sản phẩm trong admin (mọi trạng thái)                   |
|                  | `product:create`                                                                                                                                 | Tạo sản phẩm (DRAFT)                                        |
|                  | `product:update`                                                                                                                                 | Sửa sản phẩm DRAFT/REJECTED; với PUBLISHED thì tạo revision |
|                  | `product:delete`                                                                                                                                 | Xóa mềm                                                     |
|                  | `product:restore`                                                                                                                                | Khôi phục sau xóa mềm                                       |
|                  | `product:submit`                                                                                                                                 | Gửi duyệt                                                   |
|                  | `product:verify`                                                                                                                                 | Duyệt / từ chối, đặt trạng thái xác minh cho fact           |
|                  | `product:publish`                                                                                                                                | Xuất bản sau khi duyệt, ẩn (ARCHIVED) / hiện lại            |
|                  | `product:import`                                                                                                                                 | Import Excel/CSV (bản ghi vào DRAFT / PENDING)              |
|                  | `product:export`                                                                                                                                 | Export Excel                                                |
| ingredient       | `ingredient:read`, `ingredient:create`, `ingredient:update`, `ingredient:delete`, `ingredient:submit`, `ingredient:verify`, `ingredient:publish` | Như product                                                 |
| disease          | `disease:read`, `disease:create`, `disease:update`, `disease:delete`, `disease:submit`, `disease:verify`, `disease:publish`                      | Như product                                                 |
| article          | `article:read`, `article:create`, `article:update`, `article:delete`, `article:submit`, `article:verify`, `article:publish`                      | Như product; `publish` gồm hẹn giờ                          |
| category         | `category:read`, `category:manage`                                                                                                               | Danh mục sản phẩm (tạo/sửa/xóa/sắp xếp)                     |
| article_category | `article_category:manage`                                                                                                                        | Chuyên mục bài viết                                         |
| manufacturer     | `manufacturer:read`, `manufacturer:manage`                                                                                                       |                                                             |
| data_source      | `data_source:read`, `data_source:manage`                                                                                                         |                                                             |
| lookup           | `lookup:manage`                                                                                                                                  | Dạng bào chế, đường dùng                                    |
| media            | `media:upload`, `media:delete`                                                                                                                   |                                                             |
| review           | `review:read`                                                                                                                                    | Xem hàng đợi kiểm duyệt (mọi loại nội dung)                 |
| user             | `user:read`                                                                                                                                      | Danh sách, chi tiết, lịch sử hoạt động                      |
|                  | `user:create`, `user:update`                                                                                                                     |                                                             |
|                  | `user:lock`                                                                                                                                      | Khóa / mở khóa                                              |
|                  | `user:delete`                                                                                                                                    | Xóa mềm                                                     |
|                  | `user:assign_role`                                                                                                                               | Gán / gỡ role (kèm luật §4)                                 |
| role             | `role:read`                                                                                                                                      | Xem role và ma trận                                         |
|                  | `role:manage`                                                                                                                                    | Tạo/sửa role, sửa ma trận role × permission                 |
| audit            | `audit:read`                                                                                                                                     | Tra cứu audit log                                           |
| contact          | `contact:read`, `contact:manage`                                                                                                                 | Tin nhắn liên hệ                                            |
| profile          | `profile:update_own`                                                                                                                             | Sửa hồ sơ, đổi mật khẩu của chính mình                      |
| favorite         | `favorite:manage_own`                                                                                                                            | Thêm / bỏ yêu thích của chính mình                          |

## 4. Ma trận role × permission

Ký hiệu: ✅ có · — không.

| Permission                                               | SUPER_ADMIN | ADMIN | PHARMACIST | EDITOR | USER | GUEST |
| -------------------------------------------------------- | :---------: | :---: | :--------: | :----: | :--: | :---: |
| `dashboard:read`                                         |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `product:read`                                           |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `product:create`                                         |     ✅      |  ✅   |     —      |   ✅   |  —   |   —   |
| `product:update`                                         |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `product:delete`                                         |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `product:restore`                                        |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `product:submit`                                         |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `product:verify`                                         |     ✅      |   —   |     ✅     |   —    |  —   |   —   |
| `product:publish`                                        |     ✅      |  ✅   |     ✅     |   —    |  —   |   —   |
| `product:import`                                         |     ✅      |  ✅   |     —      |   ✅   |  —   |   —   |
| `product:export`                                         |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `article:read/create/update/submit`                      |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `article:delete`                                         |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `article:verify`                                         |     ✅      |   —   |     ✅     |   —    |  —   |   —   |
| `article:publish`                                        |     ✅      |  ✅   |     ✅     |   —    |  —   |   —   |
| `category:read`                                          |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `category:manage`                                        |     ✅      |  ✅   |     —      |   ✅   |  —   |   —   |
| `article_category:manage`                                |     ✅      |  ✅   |     —      |   ✅   |  —   |   —   |
| `manufacturer:read`                                      |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `manufacturer:manage`                                    |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `data_source:read`                                       |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `data_source:manage`                                     |     ✅      |  ✅   |     ✅     |   —    |  —   |   —   |
| `lookup:manage`                                          |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `media:upload`                                           |     ✅      |  ✅   |     ✅     |   ✅   |  —   |   —   |
| `media:delete`                                           |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `review:read`                                            |     ✅      |  ✅   |     ✅     |  ✅¹   |  —   |   —   |
| `user:read`                                              |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `user:create`, `user:update`, `user:lock`, `user:delete` |     ✅      |  ✅²  |     —      |   —    |  —   |   —   |
| `user:assign_role`                                       |     ✅      |  ✅²  |     —      |   —    |  —   |   —   |
| `role:read`                                              |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `role:manage`                                            |     ✅      |   —   |     —      |   —    |  —   |   —   |
| `audit:read`                                             |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `contact:read`, `contact:manage`                         |     ✅      |  ✅   |     —      |   —    |  —   |   —   |
| `profile:update_own`                                     |     ✅      |  ✅   |     ✅     |   ✅   |  ✅  |   —   |
| `favorite:manage_own`                                    |     ✅      |  ✅   |     ✅     |   ✅   |  ✅  |   —   |

`ingredient:*` và `disease:*` phân quyền **giống hệt** các action cùng tên của `product` (read/create/update/submit/delete/verify/publish); `restore` gộp vào `delete`, không có import/export riêng.

¹ EDITOR chỉ thấy revision do **chính mình** gửi (lọc ở service).
² ADMIN chỉ tác động lên user có **level lớn nhất < 80** (xem §4.1).

Ma trận được seed từ `ROLE_DEFAULTS` trong `@yduoc/shared` và dùng làm **dữ liệu đầu vào cho test tự động** (GĐ3): với mỗi role × mỗi endpoint admin, kỳ vọng 2xx hoặc 403.

### 4.1 Luật chống tự nâng quyền

Gọi `L(u)` = level lớn nhất trong các role của user `u`; `actor` là người thao tác.

1. **Không tự sửa role của chính mình**: `actor.id = target.id` → 403 với mọi thao tác gán/gỡ role, khóa, xóa.
2. **Chỉ tác động lên người thấp hơn**: `actor` chỉ được sửa/khóa/xóa/gán role cho `target` khi `L(target) < L(actor)`. Riêng SUPER_ADMIN được tác động lên SUPER_ADMIN khác, trừ luật 1 và luật 5.
3. **Chỉ gán role thấp hơn mình**: role được gán phải có `level < L(actor)`. Do đó chỉ SUPER_ADMIN gán được `ADMIN`, và `SUPER_ADMIN` chỉ do SUPER_ADMIN gán.
4. **`role:manage`** (chỉ SUPER_ADMIN): không được sửa `level` hoặc xóa role `is_system`; không gán permission `role:manage` cho role có level < 100.
5. **Không để hệ thống mất chủ**: không khóa, xóa, gỡ role SUPER_ADMIN của **SUPER_ADMIN đang hoạt động cuối cùng** (kiểm tra trong transaction có `SELECT … FOR UPDATE`).
6. **Không tạo user có quyền cao hơn mình** qua `POST /admin/users` (cùng luật 3).
7. Khi role/permission của user thay đổi: xóa cache `user:auth:<id>`, tăng `token_version` nếu bị gỡ role → buộc lấy token mới.
8. Đăng ký công khai luôn chỉ nhận role `USER`; mọi field `roles` trong body đăng ký bị bỏ qua.

## 5. Quy trình duyệt nội dung

Áp dụng cho `PRODUCT`, `ARTICLE`, `INGREDIENT`, `DISEASE`.

```mermaid
stateDiagram-v2
  [*] --> DRAFT : create
  DRAFT --> PENDING_REVIEW : submit
  REJECTED --> PENDING_REVIEW : submit (sau khi sửa)
  PENDING_REVIEW --> DRAFT : withdraw (người gửi)
  PENDING_REVIEW --> PUBLISHED : approve (verify + publish)
  PENDING_REVIEW --> REJECTED : reject (verify, bắt buộc lý do)
  PUBLISHED --> ARCHIVED : unpublish (publish)
  ARCHIVED --> PUBLISHED : republish (publish)
```

| Chuyển trạng thái               | Permission                        | Điều kiện                                                                            | Ghi nhận                                                                                                             |
| ------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| create → DRAFT                  | `<r>:create`                      | Validate cơ bản                                                                      | audit `CREATE`                                                                                                       |
| DRAFT/REJECTED → PENDING_REVIEW | `<r>:submit`                      | Đủ trường bắt buộc để xuất bản; fact có nội dung phải có nguồn                       | tạo `content_revisions` (snapshot + diff), audit `SUBMIT`                                                            |
| PENDING_REVIEW → DRAFT          | `<r>:submit` + là người gửi       |                                                                                      | revision `WITHDRAWN`                                                                                                 |
| PENDING_REVIEW → PUBLISHED      | `<r>:verify` **và** `<r>:publish` | Người duyệt ≠ người gửi; với từng fact chọn `VERIFIED` / `REFERENCE` / giữ `PENDING` | revision `APPROVED`; `verified_by`, `verified_at`; `published_at`; audit `APPROVE` + `PUBLISH`; revalidate cache web |
| PENDING_REVIEW → REJECTED       | `<r>:verify`                      | `review_note` bắt buộc                                                               | revision `REJECTED`, audit `REJECT`, thông báo người gửi (trong admin)                                               |
| PUBLISHED ↔ ARCHIVED            | `<r>:publish`                     |                                                                                      | audit `UNPUBLISH` / `PUBLISH`; revalidate                                                                            |

**Sửa nội dung đang PUBLISHED**:

- Người có `<r>:update` sửa → lưu thành revision `PENDING_REVIEW` (bản public không đổi). Một entity chỉ có **một** revision chờ duyệt; sửa tiếp thì cập nhật revision đó.
- Duyệt revision → áp dụng snapshot vào bảng chính trong một transaction, `current_revision_id` trỏ tới revision đó.
- Sửa **trường không chuyên môn** (ảnh, SEO, thứ tự danh mục) của bản PUBLISHED: vẫn qua revision ở v1 để đơn giản và nhất quán (ghi vào ASSUMPTIONS).

**Trạng thái xác minh** (`verification_status`) độc lập với trạng thái xuất bản:

| Giá trị            | Ý nghĩa                                                          | Ai đặt                                                                     |
| ------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `PENDING`          | Chưa xác minh (mặc định)                                         | Hệ thống                                                                   |
| `VERIFIED`         | Dược sĩ đã đối chiếu với nguồn chính thống                       | PHARMACIST/SUPER_ADMIN khi duyệt; DB CHECK bắt buộc có nguồn + người duyệt |
| `REFERENCE`        | Thông tin tham khảo từ nguồn thứ cấp, chưa đối chiếu chính thống | PHARMACIST                                                                 |
| `USER_CONTRIBUTED` | Do người dùng/đối tác đóng góp                                   | Import / nhập liệu                                                         |

Nội dung có thể **PUBLISHED nhưng không VERIFIED** (ví dụ `REFERENCE`); UI luôn hiện badge tương ứng ở từng section.

## 6. Audit log

| Nhóm       | Hành động (`action`)                                                                                                           | Dữ liệu ghi                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Xác thực   | `LOGIN`, `LOGIN_FAILED`, `LOGOUT`, `TOKEN_REUSE`, `PASSWORD_CHANGE`, `PASSWORD_RESET_REQUEST`, `PASSWORD_RESET`                | actor/email thử, IP, UA; **không** ghi mật khẩu/token     |
| Nội dung   | `CREATE`, `UPDATE`, `DELETE`, `RESTORE` cho product, ingredient, disease, article, category, manufacturer, data_source, lookup | `before` / `after` (chỉ field thay đổi với UPDATE)        |
| Duyệt      | `SUBMIT`, `WITHDRAW`, `APPROVE`, `REJECT`, `PUBLISH`, `UNPUBLISH`                                                              | revision id, lý do từ chối, trạng thái xác minh từng fact |
| Người dùng | `USER_CREATE`, `USER_UPDATE`, `USER_LOCK`, `USER_UNLOCK`, `USER_DELETE`, `ROLE_ASSIGN`, `ROLE_REVOKE`                          | target user, role trước/sau                               |
| Phân quyền | `ROLE_CREATE`, `ROLE_UPDATE`, `PERMISSION_CHANGE`                                                                              | ma trận trước/sau                                         |
| Dữ liệu    | `IMPORT`, `EXPORT`, `MEDIA_UPLOAD`, `MEDIA_DELETE`                                                                             | tên file, số dòng, bộ lọc export                          |

Mọi bản ghi gồm: `actor_id`, `actor_email`, `ip`, `user_agent`, `request_id`, `created_at`. Audit được ghi **trong cùng transaction** với thay đổi dữ liệu (thất bại thì rollback cả hai), trừ `LOGIN_FAILED` (ghi độc lập).

## 7. Cài đặt (GĐ3 – đã triển khai)

```ts
// controller
@Post()
@RequirePermissions('product:create')            // cần TẤT CẢ quyền liệt kê
create(@Body({ schema: createProductSchema }) dto: CreateProductInput, @CurrentUser() user: AuthUser) {}

@Post(':id/approve')
@RequireAnyPermission('product:verify', 'article:verify', 'ingredient:verify', 'disease:verify')
approve() {}                                       // service kiểm tra lại <entity>:verify + publish theo revision
```

- Guard global theo thứ tự: `JwtAuthGuard` (xác thực Bearer HS256, kiểm tra `tv` = `token_version`, user ACTIVE) → `PermissionsGuard` (deny by default: route không `@Public()` / `@RequireAuth()` / `@RequirePermissions()` / `@RequireAnyPermission()` → 403; chưa đăng nhập → 401).
- Quyền đọc từ cache Redis `user:auth:<id>` (TTL 60s, fallback DB), bị xóa khi khóa user, đổi role, đổi quyền của role, đổi mật khẩu → hiệu lực ngay (ASSUMPTIONS P-35). Thêm role/permission mới qua DB hoặc `/admin/roles` không cần sửa code (test RB-06).
- Luật §4.1 nằm trong `apps/api/src/modules/users/user-policy.ts` (unit test) và `RolesService` (`role:manage` chỉ cho role cấp 100, không gỡ khỏi SUPER_ADMIN, role hệ thống không xóa được).
- Quy trình §5: `ContentWorkflowService` (module `reviews`); mỗi domain service đăng ký `WorkflowAdapter`. Four-eyes áp cho cả người gửi và người đóng góp (P-32).
- `GET /api/v1/auth/me` trả `{ user, roles: [code], permissions: [code] }` để FE dựng menu; FE dùng `usePermission` / `<Can>` chỉ để ẩn/hiện.
- Test "không endpoint nào thiếu guard" (RB-02): duyệt mọi route qua `ModulesContainer`, khẳng định mỗi route có `@Public()` hoặc metadata quyền; sinh `docs/ENDPOINT_PERMISSIONS.md` và so khớp. RB-01: với mỗi role × mỗi endpoint admin, kỳ vọng 403 khi thiếu quyền, khác 401/403 khi đủ quyền.

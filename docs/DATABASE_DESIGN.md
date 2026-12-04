# DATABASE DESIGN

> Tài liệu Giai đoạn 1. PostgreSQL 17, extension `unaccent`, `pg_trgm`, `citext`. ORM: Drizzle (xem [SYSTEM_ARCHITECTURE §2.3](./SYSTEM_ARCHITECTURE.md#23-quyết-định-công-nghệ-be)).

## 1. Quy ước chung

| Quy ước        | Chi tiết                                                                                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tên            | `snake_case`, bảng số nhiều. Enum PG: `snake_case`, giá trị `UPPER_CASE`.                                                                                                                                       |
| Khóa chính     | `id uuid` (UUID v7 do ứng dụng sinh, giúp index B-tree theo thời gian; DB default `gen_random_uuid()` làm dự phòng). Bảng log lớn dùng `bigint generated always as identity`.                                   |
| Timestamp      | `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (cập nhật bởi trigger `set_updated_at()`), `deleted_at timestamptz null` (soft delete). Mọi thời gian lưu UTC. |
| Trạng thái     | Bảng thực thể chính có `status`. Bảng nội dung y dược dùng `content_status`; bảng danh mục/tra cứu dùng `record_status`.                                                                                        |
| Soft delete    | Mọi truy vấn public lọc `deleted_at IS NULL`. Unique (slug, email, code…) là **partial unique index** `WHERE deleted_at IS NULL` để tạo lại được sau khi xóa mềm.                                               |
| Người thao tác | `created_by`, `updated_by` → `users.id` (`ON DELETE SET NULL`).                                                                                                                                                 |
| Dữ liệu mẫu    | `is_sample boolean not null default false` trên các bảng nội dung (xem §7).                                                                                                                                     |
| FK             | Mặc định `ON DELETE RESTRICT`; bảng nối dùng `ON DELETE CASCADE` phía sản phẩm. Vì dùng soft delete nên hiếm khi xóa cứng.                                                                                      |
| Tiền           | Không có (không bán hàng).                                                                                                                                                                                      |

### 1.1 Enum

| Enum                  | Giá trị                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content_status`      | `DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `REJECTED`, `ARCHIVED`                                                                                                    |
| `record_status`       | `ACTIVE`, `INACTIVE`                                                                                                                                              |
| `user_status`         | `ACTIVE`, `LOCKED`, `DISABLED`                                                                                                                                    |
| `verification_status` | `VERIFIED`, `PENDING`, `REFERENCE`, `USER_CONTRIBUTED`                                                                                                            |
| `product_type`        | `DRUG` (thuốc), `SUPPLEMENT` (TPCN), `HERBAL` (dược liệu/đông y), `MEDICAL_DEVICE` (TBYT), `PERSONAL_CARE` (chăm sóc sức khỏe)                                    |
| `prescription_type`   | `RX` (kê đơn), `OTC` (không kê đơn), `NOT_APPLICABLE` (không phải thuốc), `UNKNOWN` (chưa có nguồn)                                                               |
| `registration_status` | `ACTIVE` (đang lưu hành), `EXPIRED`, `REVOKED` (thu hồi), `SUSPENDED`, `UNKNOWN`                                                                                  |
| `fact_type`           | xem §3                                                                                                                                                            |
| `data_source_type`    | `OFFICIAL` (cơ quan quản lý), `MANUFACTURER` (nhà sản xuất công bố), `REFERENCE` (tài liệu tham khảo), `USER_CONTRIBUTED`, `INTERNAL_SAMPLE` (dữ liệu mẫu nội bộ) |
| `revision_status`     | `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN`, `SUPERSEDED`                                                                                               |
| `content_entity`      | `PRODUCT`, `ARTICLE`, `INGREDIENT`, `DISEASE`                                                                                                                     |
| `disease_relation`    | `LABELED_INDICATION` (chỉ định theo nhãn/tờ HDSD được công bố), `RELATED` (liên quan theo nguồn tham khảo)                                                        |

> Enum dùng chung được khai báo **một lần** trong `@yduoc/shared/enums.ts`, Drizzle schema và Zod schema đều tham chiếu từ đó.

## 2. ERD

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  users ||--o{ refresh_tokens : owns
  users ||--o{ password_reset_tokens : owns
  users ||--o{ favorites : marks
  users ||--o{ audit_logs : acts

  categories ||--o{ categories : parent
  categories ||--o{ product_categories : groups
  products ||--o{ product_categories : in
  manufacturers ||--o{ products : makes
  countries ||--o{ products : origin
  countries ||--o{ manufacturers : located
  dosage_forms ||--o{ products : form
  administration_routes ||--o{ products : route

  products ||--o{ product_ingredients : contains
  ingredients ||--o{ product_ingredients : in
  products ||--o{ product_facts : describes
  products ||--o{ product_diseases : relates
  diseases ||--o{ product_diseases : relates
  products ||--o{ product_images : shows
  media_files ||--o{ product_images : file
  products ||--o{ product_references : cites
  products ||--|| product_search : indexed
  products ||--o{ favorites : favorited

  data_sources ||--o{ product_facts : source
  data_sources ||--o{ product_ingredients : source
  data_sources ||--o{ products : source
  data_sources ||--o{ product_references : source

  article_categories ||--o{ article_categories : parent
  article_categories ||--o{ articles : groups
  users ||--o{ articles : writes
  media_files ||--o{ articles : cover

  content_revisions }o--|| users : submitted_by

  users {
    uuid id PK
    citext email
    text password_hash
    user_status status
    int token_version
  }
  products {
    uuid id PK
    text code
    text name
    text slug
    product_type product_type
    content_status status
    verification_status verification_status
    bool is_sample
  }
  product_facts {
    uuid id PK
    uuid product_id FK
    fact_type fact_type
    text content_html
    verification_status verification_status
    uuid data_source_id FK
  }
  product_ingredients {
    uuid id PK
    uuid product_id FK
    uuid ingredient_id FK
    numeric strength_value
    text strength_unit
    verification_status verification_status
  }
  content_revisions {
    uuid id PK
    content_entity entity_type
    uuid entity_id
    jsonb snapshot
    revision_status status
  }
```

Các bảng thống kê và phụ trợ (`search_logs`, `page_view_daily`, `site_visit_daily`, `slug_redirects`, `contact_messages`, `import_jobs`, `audit_logs`) không vẽ quan hệ chi tiết để sơ đồ dễ đọc.

## 3. Mô hình nguồn và xác minh (quyết định quan trọng)

### 3.1 Lựa chọn: bảng `product_facts` (một dòng / sản phẩm / loại thông tin)

Hai phương án đã cân nhắc:

| Tiêu chí                                              | **A. Bảng `product_facts`** ✅    | B. JSONB có metadata trên `products` |
| ----------------------------------------------------- | --------------------------------- | ------------------------------------ |
| FK tới `data_sources`, `users` (verified_by)          | Có, toàn vẹn tham chiếu           | Không (chỉ là chuỗi trong JSON)      |
| Truy vấn "các fact chờ xác minh", thống kê theo nguồn | SQL thường, có index              | JSON path, khó index                 |
| Duyệt / xác minh từng phần                            | Cập nhật từng dòng                | Ghi đè cả document                   |
| Audit, diff                                           | Theo dòng, rõ ràng                | Diff JSON lớn                        |
| Thêm loại thông tin mới                               | Thêm giá trị enum (migration nhỏ) | Không cần migration                  |
| Số câu truy vấn khi đọc chi tiết                      | +1 query (hoặc join)              | 0                                    |

**Chọn A** vì yêu cầu cốt lõi là _mỗi thông tin quan trọng có nguồn, người kiểm duyệt, trạng thái xác minh riêng_, cần toàn vẹn tham chiếu và truy vấn được. Chi phí thêm 1 query khi đọc chi tiết không đáng kể (đã có cache).

Thông tin **có cấu trúc** cần lọc/tra cứu (hoạt chất + hàm lượng, số đăng ký, bệnh lý liên quan) nằm ở bảng riêng, mỗi dòng cũng mang **cùng bộ cột nguồn/xác minh**:

```
-- "bộ cột provenance" (dùng lặp lại)
verification_status  verification_status  not null default 'PENDING'
verified_by          uuid null  → users.id
verified_at          timestamptz null
data_source_id       uuid null  → data_sources.id
source_url           text null           -- URL cụ thể của tài liệu
source_accessed_at   date null           -- ngày truy cập nguồn
source_note          text null           -- ví dụ: "Tờ HDSD bản 03/2024, mục 4"
```

Ràng buộc chung (CHECK):

- `verification_status = 'VERIFIED'` ⇒ `verified_by IS NOT NULL AND verified_at IS NOT NULL AND (data_source_id IS NOT NULL OR source_url IS NOT NULL)`.
- `source_url IS NOT NULL` ⇒ `source_accessed_at IS NOT NULL`.

Các bảng mang bộ cột provenance: `products` (mức sản phẩm, cho thông tin đăng ký và nhà sản xuất), `product_facts`, `product_ingredients`, `product_diseases`, `ingredients`, `diseases`, `manufacturers`, `articles` (chỉ `verification_status`, `verified_by`, `verified_at`).

### 3.2 `fact_type` và ánh xạ 10 tab

| Tab                      | Dữ liệu                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| 1. Tổng quan             | Cột của `products` (tên, tên thương mại, loại, dạng bào chế, quy cách, xuất xứ, kê đơn) + fact `DESCRIPTION` |
| 2. Thành phần            | `product_ingredients` (hoạt chất, hàm lượng) + fact `COMPOSITION_NOTE` (tá dược, ghi chú)                    |
| 3. Công dụng và chỉ định | fact `CLAIMED_USES` (công dụng công bố, chủ yếu TPCN/TBYT) + fact `INDICATIONS` + `product_diseases`         |
| 4. Hướng dẫn sử dụng     | fact `DOSAGE_ADMINISTRATION` + fact `STORAGE`                                                                |
| 5. Chống chỉ định        | fact `CONTRAINDICATIONS`                                                                                     |
| 6. Tác dụng phụ          | fact `ADVERSE_EFFECTS`                                                                                       |
| 7. Tương tác thuốc       | fact `INTERACTIONS`                                                                                          |
| 8. Cảnh báo              | fact `WARNINGS_PRECAUTIONS`                                                                                  |
| 9. Nhà sản xuất          | `manufacturers` + cột đăng ký lưu hành trên `products`                                                       |
| 10. Tài liệu tham khảo   | `product_references` + tổng hợp nguồn của mọi fact                                                           |

Fact không tồn tại hoặc `content_html` rỗng ⇒ UI hiển thị **"Chưa có thông tin"**.

## 4. Chi tiết bảng

Ký hiệu: **PK** khóa chính, **FK** khóa ngoại, **UQ** unique, **IX** index. Cột `created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by` không liệt kê lại nếu bảng ghi "(audit cols)".

### 4.1 Người dùng và phân quyền

#### `users`

| Cột               | Kiểu         | Ràng buộc                                       | Ghi chú                                                |
| ----------------- | ------------ | ----------------------------------------------- | ------------------------------------------------------ |
| id                | uuid         | PK                                              |                                                        |
| email             | citext       | not null; UQ partial `WHERE deleted_at IS NULL` | Không phân biệt hoa thường                             |
| password_hash     | text         | not null                                        | Argon2id (chuỗi PHC)                                   |
| full_name         | varchar(120) | not null                                        |                                                        |
| phone             | varchar(20)  | null                                            |                                                        |
| avatar_media_id   | uuid         | FK media_files, null                            |                                                        |
| status            | user_status  | not null default `ACTIVE`                       | `LOCKED` không đăng nhập được                          |
| token_version     | int          | not null default 0                              | Tăng khi khóa / đổi mật khẩu → vô hiệu access token cũ |
| email_verified_at | timestamptz  | null                                            | Dự phòng (chưa bắt buộc ở v1)                          |
| last_login_at     | timestamptz  | null                                            |                                                        |
| locked_reason     | text         | null                                            |                                                        |
| (audit cols)      |              |                                                 |                                                        |

IX: `(status)`, `(created_at desc)`.

#### `roles`

| Cột                                  | Kiểu         | Ràng buộc              | Ghi chú                                                                                               |
| ------------------------------------ | ------------ | ---------------------- | ----------------------------------------------------------------------------------------------------- |
| id                                   | uuid         | PK                     |                                                                                                       |
| code                                 | varchar(50)  | not null, UQ           | `SUPER_ADMIN`, `ADMIN`, …                                                                             |
| name                                 | varchar(100) | not null               | Tên hiển thị tiếng Việt                                                                               |
| description                          | text         | null                   |                                                                                                       |
| level                                | smallint     | not null               | Thứ bậc: SUPER_ADMIN 100, ADMIN 80, PHARMACIST 60, EDITOR 50, USER 10. Dùng cho luật chống nâng quyền |
| is_system                            | boolean      | not null default false | Role hệ thống không xóa / đổi code được                                                               |
| (created_at, updated_at, deleted_at) |              |                        |                                                                                                       |

#### `permissions`

| Cột         | Kiểu        | Ràng buộc                             |
| ----------- | ----------- | ------------------------------------- |
| id          | uuid        | PK                                    |
| code        | varchar(80) | not null, UQ – dạng `resource:action` |
| resource    | varchar(40) | not null                              |
| action      | varchar(40) | not null                              |
| description | text        | null                                  |
| created_at  | timestamptz |                                       |

UQ `(resource, action)`.

#### `user_roles`

| Cột         | Kiểu        | Ràng buộc                  |
| ----------- | ----------- | -------------------------- |
| user_id     | uuid        | FK users ON DELETE CASCADE |
| role_id     | uuid        | FK roles                   |
| assigned_by | uuid        | FK users, null             |
| assigned_at | timestamptz | default now()              |

PK `(user_id, role_id)`; IX `(role_id)`.

#### `role_permissions`

PK `(role_id, permission_id)`; FK cascade theo role; IX `(permission_id)`.

#### `refresh_tokens`

| Cột            | Kiểu         | Ràng buộc                  | Ghi chú                                                          |
| -------------- | ------------ | -------------------------- | ---------------------------------------------------------------- |
| id             | uuid         | PK                         |                                                                  |
| user_id        | uuid         | FK users CASCADE, not null |                                                                  |
| family_id      | uuid         | not null                   | Cùng một phiên đăng nhập; phát hiện dùng lại → thu hồi cả family |
| token_hash     | char(64)     | not null, UQ               | SHA-256 của token ngẫu nhiên 32 byte                             |
| expires_at     | timestamptz  | not null                   | 30 ngày                                                          |
| revoked_at     | timestamptz  | null                       |                                                                  |
| replaced_by_id | uuid         | FK refresh_tokens, null    |                                                                  |
| user_agent     | varchar(255) | null                       |                                                                  |
| ip             | inet         | null                       |                                                                  |
| created_at     | timestamptz  |                            |                                                                  |

IX `(user_id)`, `(family_id)`, `(expires_at)` (job dọn token hết hạn).

#### `password_reset_tokens`

`id`, `user_id` FK, `token_hash` char(64) UQ, `expires_at` (30 phút), `used_at` null, `created_at`. IX `(user_id)`.

### 4.2 Danh mục và tra cứu phụ

#### `categories` (danh mục sản phẩm, cây cha/con)

| Cột            | Kiểu          | Ràng buộc                             | Ghi chú                                                                           |
| -------------- | ------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| id             | uuid          | PK                                    |                                                                                   |
| parent_id      | uuid          | FK categories, null                   |                                                                                   |
| name           | varchar(150)  | not null                              |                                                                                   |
| name_norm      | text          | GENERATED `vi_normalize(name)` STORED |                                                                                   |
| slug           | varchar(180)  | not null; UQ partial                  |                                                                                   |
| description    | text          | null                                  |                                                                                   |
| image_media_id | uuid          | FK media_files, null                  |                                                                                   |
| sort_order     | int           | not null default 0                    |                                                                                   |
| path           | text          | not null                              | Materialized path các id: `/<root>/<child>/` – truy vấn cây con bằng `LIKE path%` |
| depth          | smallint      | not null                              | Giới hạn ≤ 3 cấp                                                                  |
| status         | record_status | not null default `ACTIVE`             |                                                                                   |
| is_sample      | boolean       | not null default false                |                                                                                   |
| (audit cols)   |               |                                       |                                                                                   |

IX `(parent_id, sort_order)`, `(path text_pattern_ops)`, GIN `(name_norm gin_trgm_ops)`. CHECK `parent_id <> id`.

#### `countries`

`code char(2) PK` (ISO 3166-1 alpha-2), `name_vi varchar(100)`, `name_en varchar(100)`. Seed từ danh sách ISO công khai.

#### `dosage_forms` (dạng bào chế) và `administration_routes` (đường dùng)

`id uuid PK`, `name varchar(100) not null UQ`, `slug UQ`, `sort_order int`, `status record_status`, `created_at`, `updated_at`. Đây là **danh mục phân loại** (ví dụ "Viên nén", "Đường uống"), không phải thông tin y khoa của sản phẩm.

#### `manufacturers`

| Cột               | Kiểu          | Ràng buộc          |
| ----------------- | ------------- | ------------------ |
| id                | uuid          | PK                 |
| name              | varchar(200)  | not null           |
| name_norm         | text          | GENERATED          |
| slug              | varchar(220)  | UQ partial         |
| country_code      | char(2)       | FK countries, null |
| address           | text          | null               |
| website           | varchar(255)  | null               |
| description       | text          | null               |
| status            | record_status | default `ACTIVE`   |
| is_sample         | boolean       | default false      |
| (provenance cols) |               |                    |
| (audit cols)      |               |                    |

IX GIN `(name_norm gin_trgm_ops)`, `(country_code)`.

#### `data_sources`

| Cột             | Kiểu             | Ràng buộc            | Ghi chú                                         |
| --------------- | ---------------- | -------------------- | ----------------------------------------------- |
| id              | uuid             | PK                   |                                                 |
| name            | varchar(200)     | not null, UQ partial | Ví dụ "Cơ sở dữ liệu thuốc của cơ quan quản lý" |
| organization    | varchar(200)     | null                 | Đơn vị cung cấp                                 |
| url             | varchar(500)     | null                 |                                                 |
| source_type     | data_source_type | not null             |                                                 |
| description     | text             | null                 |                                                 |
| legal_note      | text             | null                 | Điều kiện sử dụng, bản quyền                    |
| last_updated_at | date             | null                 | Ngày nguồn cập nhật                             |
| status          | record_status    | default `ACTIVE`     |                                                 |
| is_sample       | boolean          | default false        |                                                 |
| (audit cols)    |                  |                      |                                                 |

### 4.3 Hoạt chất, bệnh lý

#### `ingredients`

| Cột                             | Kiểu           | Ràng buộc                                                                                            | Ghi chú               |
| ------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| id                              | uuid           | PK                                                                                                   |                       |
| name                            | varchar(200)   | not null                                                                                             | Tên tiếng Việt / INN  |
| name_en                         | varchar(200)   | null                                                                                                 |                       |
| other_names                     | text[]         | not null default '{}'                                                                                | Tên khác, đồng nghĩa  |
| slug                            | varchar(220)   | UQ partial                                                                                           |                       |
| atc_code                        | varchar(10)    | null                                                                                                 | Chỉ nhập khi có nguồn |
| description_html                | text           | null                                                                                                 | Đã sanitize           |
| name_norm                       | text           | GENERATED `vi_normalize(name)`                                                                       |                       |
| search_norm                     | text           | GENERATED `vi_normalize(name ‖ ' ' ‖ coalesce(name_en,'') ‖ ' ' ‖ array_to_string(other_names,' '))` |                       |
| status                          | content_status | default `DRAFT`                                                                                      |                       |
| is_sample                       | boolean        | default false                                                                                        |                       |
| published_at                    | timestamptz    | null                                                                                                 |                       |
| (provenance cols), (audit cols) |                |                                                                                                      |                       |

IX GIN `(name_norm gin_trgm_ops)`, GIN `(search_norm gin_trgm_ops)`, `(status)`.

#### `diseases`

Giống `ingredients`: `name`, `other_names text[]`, `slug`, `icd10_code varchar(10) null`, `summary text`, `content_html text`, `name_norm`, `search_norm`, `status content_status`, `is_sample`, `published_at`, provenance, audit. Không có cột "điều trị khuyến nghị".

### 4.4 Sản phẩm

#### `products`

| Cột                     | Kiểu                | Ràng buộc                      | Ghi chú                                                  |
| ----------------------- | ------------------- | ------------------------------ | -------------------------------------------------------- |
| id                      | uuid                | PK                             |                                                          |
| code                    | varchar(50)         | not null, UQ partial           | Mã sản phẩm nội bộ (tự sinh `SP-000123` nếu không nhập)  |
| name                    | varchar(255)        | not null                       |                                                          |
| trade_name              | varchar(255)        | null                           | Tên thương mại                                           |
| slug                    | varchar(280)        | not null, UQ partial           |                                                          |
| product_type            | product_type        | not null                       |                                                          |
| prescription_type       | prescription_type   | not null default `UNKNOWN`     | Chỉ đặt RX/OTC khi có nguồn                              |
| manufacturer_id         | uuid                | FK manufacturers, null         |                                                          |
| origin_country_code     | char(2)             | FK countries, null             | Xuất xứ                                                  |
| dosage_form_id          | uuid                | FK dosage_forms, null          |                                                          |
| administration_route_id | uuid                | FK administration_routes, null |                                                          |
| packaging               | varchar(255)        | null                           | Quy cách đóng gói, theo nguồn                            |
| short_description       | varchar(500)        | null                           | Dùng cho card, meta description                          |
| registration_number     | varchar(50)         | null                           | Số đăng ký lưu hành. Chỉ nhập khi có nguồn               |
| registration_status     | registration_status | not null default `UNKNOWN`     |                                                          |
| registration_issued_at  | date                | null                           |                                                          |
| registration_expires_at | date                | null                           |                                                          |
| status                  | content_status      | not null default `DRAFT`       |                                                          |
| published_at            | timestamptz         | null                           |                                                          |
| current_revision_id     | uuid                | FK content_revisions, null     | Revision đã áp dụng gần nhất                             |
| view_count              | bigint              | not null default 0             | Cập nhật bởi job flush                                   |
| is_sample               | boolean             | not null default false         |                                                          |
| seo_title               | varchar(70)         | null                           |                                                          |
| seo_description         | varchar(170)        | null                           |                                                          |
| (provenance cols)       |                     |                                | Mức sản phẩm: nguồn cho thông tin đăng ký / nhà sản xuất |
| (audit cols)            |                     |                                |                                                          |

IX: `(status, published_at desc)` partial `WHERE deleted_at IS NULL`, `(manufacturer_id)`, `(product_type)`, `(prescription_type)`, `(dosage_form_id)`, `(administration_route_id)`, `(origin_country_code)`, `(registration_status)`, `(view_count desc)`, `(updated_at desc)`, UQ partial `(registration_number) WHERE registration_number IS NOT NULL AND deleted_at IS NULL`.

CHECK: `registration_expires_at IS NULL OR registration_issued_at IS NULL OR registration_expires_at >= registration_issued_at`; `is_sample = false OR name LIKE '[MẪU]%'`.

#### `product_categories`

`product_id` FK CASCADE, `category_id` FK, `is_primary boolean default false`. PK `(product_id, category_id)`; UQ partial `(product_id) WHERE is_primary` (mỗi sản phẩm một danh mục chính); IX `(category_id)`.

#### `product_ingredients`

| Cột                    | Kiểu          | Ràng buộc             | Ghi chú                                        |
| ---------------------- | ------------- | --------------------- | ---------------------------------------------- |
| id                     | uuid          | PK                    |                                                |
| product_id             | uuid          | FK CASCADE, not null  |                                                |
| ingredient_id          | uuid          | FK, not null          |                                                |
| strength_value         | numeric(14,4) | null                  | Hàm lượng (số). Null nếu chưa có nguồn         |
| strength_unit          | varchar(20)   | null                  | `mg`, `g`, `mcg`, `IU`, `%`…                   |
| strength_basis         | varchar(60)   | null                  | "trong mỗi viên", "trong 5 ml"…                |
| strength_text          | varchar(120)  | null                  | Nguyên văn theo nguồn, ưu tiên hiển thị nếu có |
| is_active              | boolean       | not null default true | Hoạt chất / tá dược                            |
| sort_order             | int           | default 0             |                                                |
| (provenance cols)      |               |                       |                                                |
| created_at, updated_at |               |                       |                                                |

UQ `(product_id, ingredient_id)`; IX `(ingredient_id)`. CHECK `strength_value IS NULL OR strength_unit IS NOT NULL`.

#### `product_facts`

| Cột                    | Kiểu      | Ràng buộc            | Ghi chú                               |
| ---------------------- | --------- | -------------------- | ------------------------------------- |
| id                     | uuid      | PK                   |                                       |
| product_id             | uuid      | FK CASCADE, not null |                                       |
| fact_type              | fact_type | not null             |                                       |
| content_html           | text      | not null             | Sanitize khi lưu                      |
| content_text           | text      | not null             | Bản text thuần (tìm kiếm, diff, meta) |
| (provenance cols)      |           |                      |                                       |
| updated_by             | uuid      | FK users             |                                       |
| created_at, updated_at |           |                      |                                       |

UQ `(product_id, fact_type)`; IX `(verification_status)`, `(data_source_id)`.

`fact_type`: `DESCRIPTION`, `COMPOSITION_NOTE`, `CLAIMED_USES`, `INDICATIONS`, `DOSAGE_ADMINISTRATION`, `STORAGE`, `CONTRAINDICATIONS`, `ADVERSE_EFFECTS`, `INTERACTIONS`, `WARNINGS_PRECAUTIONS`.

#### `product_diseases`

`product_id` FK CASCADE, `disease_id` FK, `relation_type disease_relation not null`, provenance cols, `created_at`. PK `(product_id, disease_id)`; IX `(disease_id)`.

#### `product_images`

`id`, `product_id` FK CASCADE, `media_id` FK media_files, `alt varchar(200)`, `sort_order int`, `is_primary boolean`, `created_at`. UQ partial `(product_id) WHERE is_primary`; IX `(product_id, sort_order)`.

#### `product_references` (Tài liệu tham khảo)

`id`, `product_id` FK CASCADE, `title varchar(300) not null`, `url varchar(500) null`, `publisher varchar(200) null`, `published_on date null`, `accessed_at date null`, `data_source_id` FK null, `sort_order int`, `created_at`. CHECK `url IS NULL OR accessed_at IS NOT NULL`.

#### `product_search` (phi chuẩn hóa cho tìm kiếm)

| Cột         | Kiểu                                                           | Ghi chú                                                                                                                                                        |
| ----------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| product_id  | uuid PK, FK CASCADE                                            |                                                                                                                                                                |
| name_norm   | text not null                                                  | `vi_normalize(name ‖ ' ' ‖ trade_name)`                                                                                                                        |
| code_norm   | text not null                                                  | Mã + số đăng ký, chuẩn hóa                                                                                                                                     |
| search_text | text not null                                                  | Chuẩn hóa: tên, tên thương mại, mã, số đăng ký, tên + tên khác của hoạt chất, nhà sản xuất, danh mục, công dụng (`CLAIMED_USES`/`INDICATIONS` cắt 2.000 ký tự) |
| tsv         | tsvector GENERATED `to_tsvector('simple', search_text)` STORED | Khớp cụm từ                                                                                                                                                    |
| updated_at  | timestamptz                                                    |                                                                                                                                                                |

IX GIN `(name_norm gin_trgm_ops)`, GIN `(search_text gin_trgm_ops)`, GIN `(tsv)`, B-tree `(code_norm)`.

Cập nhật bằng hàm SQL `refresh_product_search(product_id uuid)` do service gọi **trong cùng transaction** khi sản phẩm, hoạt chất của sản phẩm, fact công dụng, hoặc danh mục thay đổi. Đổi tên hoạt chất/nhà sản xuất/danh mục → `refresh_product_search` cho các sản phẩm liên quan (job nền nếu > 500 sản phẩm).

### 4.5 Bài viết

#### `article_categories` (chuyên mục bài viết)

`id`, `parent_id` FK null, `name`, `slug` UQ partial, `description`, `sort_order`, `status record_status`, `is_sample`, audit cols.

#### `articles`

| Cột                                           | Kiểu           | Ràng buộc                       | Ghi chú                              |
| --------------------------------------------- | -------------- | ------------------------------- | ------------------------------------ |
| id                                            | uuid           | PK                              |                                      |
| category_id                                   | uuid           | FK article_categories, not null |                                      |
| title                                         | varchar(255)   | not null                        |                                      |
| title_norm                                    | text           | GENERATED                       |                                      |
| slug                                          | varchar(280)   | UQ partial                      |                                      |
| excerpt                                       | varchar(500)   | null                            |                                      |
| content_html                                  | text           | not null                        | Sanitize khi lưu                     |
| toc                                           | jsonb          | null                            | Mục lục sinh từ heading khi lưu      |
| cover_media_id                                | uuid           | FK media_files, null            |                                      |
| author_id                                     | uuid           | FK users                        |                                      |
| status                                        | content_status | default `DRAFT`                 |                                      |
| scheduled_at                                  | timestamptz    | null                            | Hẹn giờ xuất bản (job mỗi phút)      |
| published_at                                  | timestamptz    | null                            |                                      |
| seo_title, seo_description                    | varchar        | null                            |                                      |
| og_image_media_id                             | uuid           | FK media_files, null            |                                      |
| verification_status, verified_by, verified_at |                |                                 | Nội dung y khoa cần PHARMACIST duyệt |
| view_count                                    | bigint         | default 0                       |                                      |
| is_sample                                     | boolean        | default false                   |                                      |
| (audit cols)                                  |                |                                 |                                      |

IX `(status, published_at desc)`, `(category_id)`, GIN `(title_norm gin_trgm_ops)`, `(scheduled_at) WHERE status = 'PENDING_REVIEW' OR scheduled_at IS NOT NULL`.

### 4.6 Media

#### `media_files`

| Cột                    | Kiểu            | Ghi chú                                             |
| ---------------------- | --------------- | --------------------------------------------------- |
| id                     | uuid PK         |                                                     |
| storage_key            | varchar(300) UQ | Key gốc trong storage                               |
| variants               | jsonb           | `{ "thumb": {key,width,height}, "md": …, "lg": … }` |
| mime_type              | varchar(50)     | Đã xác minh bằng magic bytes                        |
| size_bytes             | int             |                                                     |
| width, height          | int             |                                                     |
| checksum_sha256        | char(64)        | IX, phát hiện trùng                                 |
| original_name          | varchar(255)    | Đã làm sạch, chỉ để hiển thị                        |
| uploaded_by            | uuid FK users   |                                                     |
| created_at, deleted_at |                 |                                                     |

### 4.7 Quy trình duyệt

#### `content_revisions`

| Cột          | Kiểu            | Ràng buộc      | Ghi chú                                                         |
| ------------ | --------------- | -------------- | --------------------------------------------------------------- |
| id           | uuid            | PK             |                                                                 |
| entity_type  | content_entity  | not null       |                                                                 |
| entity_id    | uuid            | not null       |                                                                 |
| revision_no  | int             | not null       | Tăng dần theo entity                                            |
| snapshot     | jsonb           | not null       | Toàn bộ dữ liệu đề xuất (gồm facts, ingredients, diseases, ảnh) |
| diff         | jsonb           | null           | Diff so với bản đã xuất bản (field-level)                       |
| status       | revision_status | not null       |                                                                 |
| submitted_by | uuid            | FK users       |                                                                 |
| submitted_at | timestamptz     |                |                                                                 |
| reviewed_by  | uuid            | FK users, null |                                                                 |
| reviewed_at  | timestamptz     | null           |                                                                 |
| review_note  | text            | null           | Bắt buộc khi `REJECTED` (CHECK)                                 |
| created_at   | timestamptz     |                |                                                                 |

UQ `(entity_type, entity_id, revision_no)`; UQ partial `(entity_type, entity_id) WHERE status = 'PENDING_REVIEW'` (mỗi entity tối đa một revision chờ duyệt); IX `(status, submitted_at)`.

### 4.8 Người dùng – tương tác

#### `favorites`

`user_id` FK CASCADE, `product_id` FK CASCADE, `created_at`. PK `(user_id, product_id)`; IX `(product_id)`.

#### `contact_messages`

`id`, `full_name varchar(120)`, `email citext`, `phone varchar(20) null`, `subject varchar(200)`, `message text` (≤ 5.000 ký tự), `status` (`NEW`, `READ`, `ARCHIVED`), `ip_hash char(64)` (không lưu IP thô), `handled_by` FK null, `handled_at`, `created_at`. IX `(status, created_at desc)`.

### 4.9 Audit, thống kê, SEO, import

#### `audit_logs` (append-only)

| Cột           | Kiểu               | Ghi chú                                                                                                                                                                                                                                                                        |
| ------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id            | bigint identity PK |                                                                                                                                                                                                                                                                                |
| actor_id      | uuid null          | FK users ON DELETE SET NULL                                                                                                                                                                                                                                                    |
| actor_email   | citext null        | Snapshot tại thời điểm hành động                                                                                                                                                                                                                                               |
| action        | varchar(50)        | `LOGIN`, `LOGIN_FAILED`, `CREATE`, `UPDATE`, `DELETE`, `RESTORE`, `SUBMIT`, `APPROVE`, `REJECT`, `PUBLISH`, `UNPUBLISH`, `ROLE_ASSIGN`, `ROLE_REVOKE`, `USER_LOCK`, `USER_UNLOCK`, `PASSWORD_CHANGE`, `PASSWORD_RESET`, `TOKEN_REUSE`, `IMPORT`, `EXPORT`, `PERMISSION_CHANGE` |
| resource_type | varchar(40)        | `product`, `user`, `role`…                                                                                                                                                                                                                                                     |
| resource_id   | text null          |                                                                                                                                                                                                                                                                                |
| before        | jsonb null         | Giá trị trước (đã loại trường nhạy cảm)                                                                                                                                                                                                                                        |
| after         | jsonb null         | Giá trị sau                                                                                                                                                                                                                                                                    |
| metadata      | jsonb null         | Ví dụ lý do từ chối, số dòng import                                                                                                                                                                                                                                            |
| ip            | inet null          |                                                                                                                                                                                                                                                                                |
| user_agent    | varchar(255) null  |                                                                                                                                                                                                                                                                                |
| request_id    | varchar(64) null   |                                                                                                                                                                                                                                                                                |
| created_at    | timestamptz        |                                                                                                                                                                                                                                                                                |

IX `(created_at desc)`, `(actor_id, created_at desc)`, `(resource_type, resource_id, created_at desc)`, `(action, created_at desc)`. Quyền DB của ứng dụng: chỉ `INSERT`, `SELECT` trên bảng này (GĐ8: tách role DB). Khi vượt ~10 triệu dòng thì partition theo tháng.

#### `search_logs`

| Cột          | Kiểu               | Ghi chú                                 |
| ------------ | ------------------ | --------------------------------------- |
| id           | bigint identity PK |                                         |
| query_norm   | varchar(100)       | Từ khóa **đã chuẩn hóa**, cắt 100 ký tự |
| result_count | int                |                                         |
| filters      | jsonb              | Bộ lọc đã dùng (chỉ id/enum)            |
| sort         | varchar(20)        |                                         |
| created_at   | timestamptz        |                                         |

Không lưu user id, IP, user agent. IX `(created_at)`, `(query_norm, created_at)`, partial `(created_at) WHERE result_count = 0`. Giữ 180 ngày (job dọn).

#### `page_view_daily`

`entity_type varchar(20)` (`PRODUCT`, `ARTICLE`, `INGREDIENT`, `DISEASE`, `CATEGORY`), `entity_id uuid`, `view_date date`, `views int`. PK `(entity_type, entity_id, view_date)`; IX `(view_date)`.

#### `site_visit_daily`

`view_date date PK`, `page_views int`, `unique_visitors int` (đếm bằng HyperLogLog Redis `PFCOUNT`).

#### `slug_redirects`

`id`, `entity_type content_entity|'CATEGORY'`, `old_slug varchar(280)`, `entity_id uuid`, `created_at`. UQ `(entity_type, old_slug)`. Ghi khi đổi slug của bản ghi đã từng xuất bản.

#### `import_jobs`

`id`, `kind` (`PRODUCT`, …), `original_name`, `status` (`VALIDATING`, `VALIDATED`, `IMPORTING`, `COMPLETED`, `FAILED`, `CANCELLED`), `total_rows`, `valid_rows`, `error_rows`, `errors jsonb` (`[{row, field, code, message}]`), `preview jsonb`, `created_by`, `created_at`, `finished_at`.

## 5. Chiến lược tìm kiếm

### 5.1 Chuẩn hóa tiếng Việt

```sql
-- unaccent() là STABLE nên không dùng được trong generated column/index.
-- Bọc lại bằng hàm IMMUTABLE với dictionary chỉ định rõ.
CREATE FUNCTION immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

CREATE FUNCTION vi_normalize(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$
    SELECT btrim(regexp_replace(
      lower(immutable_unaccent(translate($1, 'đĐ', 'dD'))),
      '[^a-z0-9]+', ' ', 'g'))
  $$;
-- vi_normalize('Thuốc hạ sốt Đông y') = 'thuoc ha sot dong y'
```

- `normalizeVi()` trong `@yduoc/shared` cài đặt **cùng thuật toán** (NFD + bỏ dấu + đ→d + lowercase + gộp ký tự không phải chữ/số). Có test đối chiếu kết quả JS ↔ SQL trên bộ mẫu (GĐ5).
- Từ khóa được chuẩn hóa ở API trước khi đưa vào truy vấn.

### 5.2 Truy vấn và xếp hạng

```sql
-- :q đã chuẩn hóa; set_limit/similarity_threshold = 0.3
WITH candidates AS (
  SELECT p.id,
    CASE
      WHEN ps.code_norm = :q OR ps.name_norm = :q          THEN 100  -- khớp chính xác mã/tên
      WHEN ps.name_norm LIKE :q || '%'                     THEN 80   -- bắt đầu bằng
      WHEN ps.name_norm LIKE '%' || :q || '%'              THEN 60   -- tên chứa
      WHEN ps.search_text LIKE '%' || :q || '%'            THEN 40   -- nội dung chứa
      ELSE 0
    END
    + 30 * word_similarity(:q, ps.name_norm)
    + 10 * ts_rank(ps.tsv, plainto_tsquery('simple', :q))   AS score
  FROM product_search ps
  JOIN products p ON p.id = ps.product_id
  WHERE p.status = 'PUBLISHED' AND p.deleted_at IS NULL
    AND (ps.search_text LIKE '%' || :q || '%'    -- dùng GIN trigram
         OR :q <% ps.name_norm                    -- word_similarity, chịu lỗi gõ
         OR ps.tsv @@ plainto_tsquery('simple', :q))
    AND /* bộ lọc */
)
SELECT … ORDER BY score DESC, p.view_count DESC, p.id LIMIT :pageSize OFFSET :offset;
```

- Ví dụ "paracetamon" ↔ "paracetamol": `word_similarity` cao → khớp qua `<%`.
- Facet: chạy trên CTE đã lọc theo từ khóa (bỏ chính facet đó ra khỏi điều kiện), `GROUP BY` từng chiều: `product_type`, `category`, `dosage_form`, `route`, `manufacturer`, `origin_country`, `registration_status`, `prescription_type`.
- Sắp xếp: `relevance` (mặc định khi có q), `name_asc` (`name_norm`), `updated_desc`, `views_desc`. Sort qua whitelist, không nối chuỗi.
- Giới hạn: `q` ≤ 100 ký tự, `pageSize` ≤ 50, `page` ≤ 200 (chống deep pagination), `statement_timeout` 2 giây cho truy vấn search.
- Gợi ý (`suggest`): chỉ trên `name_norm` của products/ingredients/diseases/manufacturers với `LIMIT` mỗi loại, cache Redis.

## 6. Hàm, trigger, extension (migration viết tay)

| Đối tượng                                                  | Mục đích                                           |
| ---------------------------------------------------------- | -------------------------------------------------- |
| `CREATE EXTENSION IF NOT EXISTS unaccent, pg_trgm, citext` | Migration đầu tiên (không phụ thuộc script Docker) |
| `immutable_unaccent`, `vi_normalize`                       | Chuẩn hóa tiếng Việt                               |
| `set_updated_at()` + trigger `BEFORE UPDATE`               | Mọi bảng có `updated_at`                           |
| `refresh_product_search(uuid)`                             | Dựng lại dòng `product_search`                     |
| CHECK provenance (§3.1)                                    | Không cho `VERIFIED` khi thiếu nguồn/người duyệt   |

## 7. Quy ước dữ liệu mẫu (seed)

1. Bảng nội dung (`products`, `ingredients`, `diseases`, `manufacturers`, `articles`, `categories`, `article_categories`, `data_sources`) có cột `is_sample`.
2. Bản ghi mẫu: `is_sample = true` **và** tên/tiêu đề bắt đầu bằng `[MẪU]` (CHECK trên `products`; validator seed kiểm tra các bảng khác).
3. Trường y khoa của dữ liệu mẫu (`product_facts`, hàm lượng, số đăng ký, ICD-10, ATC): **để trống**, hoặc ghi đúng câu `Dữ liệu mẫu – không dùng cho mục đích y khoa.`. Không có liều lượng, chỉ định, chống chỉ định, số đăng ký bịa.
4. Tên hoạt chất trong dữ liệu mẫu có thể là **danh pháp quốc tế công khai** (ví dụ "Paracetamol") để kiểm thử tìm kiếm, nhưng không kèm thông tin y khoa.
5. Dữ liệu mẫu gắn `data_sources` mẫu: `[MẪU] Dữ liệu mẫu nội bộ` (`source_type = INTERNAL_SAMPLE`) và `verification_status = PENDING` (không bao giờ `VERIFIED`).
6. Danh mục phân loại trung tính (quốc gia ISO, dạng bào chế, đường dùng) **không phải dữ liệu y khoa**, được seed như dữ liệu thật (`is_sample` không áp dụng).
7. Tài khoản SUPER_ADMIN lấy từ env `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD`; tài khoản demo cho các role khác chỉ tạo khi `SEED_DEMO_USERS=true`, mật khẩu từ env.
8. Dữ liệu benchmark 10.000 sản phẩm (GĐ5) sinh bằng script riêng vào **DB benchmark riêng**, không bao giờ chạy trên DB dev/prod hiển thị.
9. Public: bản ghi `is_sample` hiển thị banner "Dữ liệu mẫu", gắn `noindex` và loại khỏi sitemap. Biến `HIDE_SAMPLE_DATA=true` ẩn hoàn toàn ở production.

## 8. Migration và vận hành

- `pnpm --filter @yduoc/api db:generate` (drizzle-kit) → SQL trong `src/database/migrations`, commit vào git; `db:migrate` áp dụng; `db:seed` idempotent (upsert theo `code`/`slug`).
- Kiểm tra: `db:reset` (drop schema → migrate → seed) phải chạy sạch trên DB trống (DoD GĐ2).
- Không sửa migration đã commit; thay đổi bằng migration mới.

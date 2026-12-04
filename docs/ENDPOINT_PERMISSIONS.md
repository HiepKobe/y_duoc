# Endpoint và quyền

> Sinh tự động bởi `apps/api/test/rbac.e2e-spec.ts` (RB-02) từ metadata route – không sửa tay.
> Cập nhật: `UPDATE_ENDPOINT_DOC=1 pnpm --filter @yduoc/api test:e2e`. Test thất bại nếu bảng lệch với code.
> Phạm vi: mọi endpoint ghi dữ liệu (POST/PUT/PATCH/DELETE) và mọi endpoint đọc không công khai.

| Method | Path | Quyền |
| ------ | ---- | ----- |
| GET | `/api/v1/admin/article-categories` | `article_category:manage` |
| POST | `/api/v1/admin/article-categories` | `article_category:manage` |
| DELETE | `/api/v1/admin/article-categories/:id` | `article_category:manage` |
| GET | `/api/v1/admin/article-categories/:id` | `article_category:manage` |
| PATCH | `/api/v1/admin/article-categories/:id` | `article_category:manage` |
| GET | `/api/v1/admin/articles` | `article:read` |
| POST | `/api/v1/admin/articles` | `article:create` |
| DELETE | `/api/v1/admin/articles/:id` | `article:delete` |
| GET | `/api/v1/admin/articles/:id` | `article:read` |
| PATCH | `/api/v1/admin/articles/:id` | `article:update` |
| POST | `/api/v1/admin/articles/:id/republish` | `article:publish` |
| POST | `/api/v1/admin/articles/:id/restore` | `article:delete` |
| POST | `/api/v1/admin/articles/:id/submit` | `article:submit` |
| POST | `/api/v1/admin/articles/:id/unpublish` | `article:publish` |
| POST | `/api/v1/admin/articles/:id/withdraw` | `article:submit` |
| GET | `/api/v1/admin/audit-logs` | `audit:read` |
| POST | `/api/v1/admin/categories` | `category:manage` |
| DELETE | `/api/v1/admin/categories/:id` | `category:manage` |
| GET | `/api/v1/admin/categories/:id` | `category:read` |
| PATCH | `/api/v1/admin/categories/:id` | `category:manage` |
| PUT | `/api/v1/admin/categories/reorder` | `category:manage` |
| GET | `/api/v1/admin/categories/tree` | `category:read` |
| GET | `/api/v1/admin/data-sources` | `data_source:read` |
| POST | `/api/v1/admin/data-sources` | `data_source:manage` |
| DELETE | `/api/v1/admin/data-sources/:id` | `data_source:manage` |
| GET | `/api/v1/admin/data-sources/:id` | `data_source:read` |
| PATCH | `/api/v1/admin/data-sources/:id` | `data_source:manage` |
| GET | `/api/v1/admin/diseases` | `disease:read` |
| POST | `/api/v1/admin/diseases` | `disease:create` |
| DELETE | `/api/v1/admin/diseases/:id` | `disease:delete` |
| GET | `/api/v1/admin/diseases/:id` | `disease:read` |
| PATCH | `/api/v1/admin/diseases/:id` | `disease:update` |
| POST | `/api/v1/admin/diseases/:id/republish` | `disease:publish` |
| POST | `/api/v1/admin/diseases/:id/restore` | `disease:delete` |
| POST | `/api/v1/admin/diseases/:id/submit` | `disease:submit` |
| POST | `/api/v1/admin/diseases/:id/unpublish` | `disease:publish` |
| POST | `/api/v1/admin/diseases/:id/withdraw` | `disease:submit` |
| GET | `/api/v1/admin/ingredients` | `ingredient:read` |
| POST | `/api/v1/admin/ingredients` | `ingredient:create` |
| DELETE | `/api/v1/admin/ingredients/:id` | `ingredient:delete` |
| GET | `/api/v1/admin/ingredients/:id` | `ingredient:read` |
| PATCH | `/api/v1/admin/ingredients/:id` | `ingredient:update` |
| POST | `/api/v1/admin/ingredients/:id/republish` | `ingredient:publish` |
| POST | `/api/v1/admin/ingredients/:id/restore` | `ingredient:delete` |
| POST | `/api/v1/admin/ingredients/:id/submit` | `ingredient:submit` |
| POST | `/api/v1/admin/ingredients/:id/unpublish` | `ingredient:publish` |
| POST | `/api/v1/admin/ingredients/:id/withdraw` | `ingredient:submit` |
| GET | `/api/v1/admin/lookups/:kind` | `lookup:manage` |
| POST | `/api/v1/admin/lookups/:kind` | `lookup:manage` |
| DELETE | `/api/v1/admin/lookups/:kind/:id` | `lookup:manage` |
| PATCH | `/api/v1/admin/lookups/:kind/:id` | `lookup:manage` |
| GET | `/api/v1/admin/manufacturers` | `manufacturer:read` |
| POST | `/api/v1/admin/manufacturers` | `manufacturer:manage` |
| DELETE | `/api/v1/admin/manufacturers/:id` | `manufacturer:manage` |
| GET | `/api/v1/admin/manufacturers/:id` | `manufacturer:read` |
| PATCH | `/api/v1/admin/manufacturers/:id` | `manufacturer:manage` |
| POST | `/api/v1/admin/media` | `media:upload` |
| DELETE | `/api/v1/admin/media/:id` | `media:delete` |
| GET | `/api/v1/admin/permissions` | `role:read` |
| GET | `/api/v1/admin/products` | `product:read` |
| POST | `/api/v1/admin/products` | `product:create` |
| DELETE | `/api/v1/admin/products/:id` | `product:delete` |
| GET | `/api/v1/admin/products/:id` | `product:read` |
| PATCH | `/api/v1/admin/products/:id` | `product:update` |
| PUT | `/api/v1/admin/products/:id/categories` | `product:update` |
| PUT | `/api/v1/admin/products/:id/diseases` | `product:update` |
| DELETE | `/api/v1/admin/products/:id/facts/:factType` | `product:update` |
| PUT | `/api/v1/admin/products/:id/facts/:factType` | `product:update` |
| PUT | `/api/v1/admin/products/:id/images` | `product:update` |
| PUT | `/api/v1/admin/products/:id/ingredients` | `product:update` |
| PUT | `/api/v1/admin/products/:id/references` | `product:update` |
| POST | `/api/v1/admin/products/:id/republish` | `product:publish` |
| POST | `/api/v1/admin/products/:id/restore` | `product:restore` |
| POST | `/api/v1/admin/products/:id/submit` | `product:submit` |
| POST | `/api/v1/admin/products/:id/unpublish` | `product:publish` |
| POST | `/api/v1/admin/products/:id/withdraw` | `product:submit` |
| GET | `/api/v1/admin/reviews` | `review:read` |
| GET | `/api/v1/admin/reviews/:id` | `review:read` |
| POST | `/api/v1/admin/reviews/:id/approve` | một trong `product:verify`, `article:verify`, `ingredient:verify`, `disease:verify` (service kiểm tra tiếp) |
| POST | `/api/v1/admin/reviews/:id/reject` | một trong `product:verify`, `article:verify`, `ingredient:verify`, `disease:verify` (service kiểm tra tiếp) |
| GET | `/api/v1/admin/roles` | `role:read` |
| POST | `/api/v1/admin/roles` | `role:manage` |
| DELETE | `/api/v1/admin/roles/:id` | `role:manage` |
| PATCH | `/api/v1/admin/roles/:id` | `role:manage` |
| PUT | `/api/v1/admin/roles/:id/permissions` | `role:manage` |
| GET | `/api/v1/admin/users` | `user:read` |
| POST | `/api/v1/admin/users` | `user:create` |
| DELETE | `/api/v1/admin/users/:id` | `user:delete` |
| GET | `/api/v1/admin/users/:id` | `user:read` |
| PATCH | `/api/v1/admin/users/:id` | `user:update` |
| GET | `/api/v1/admin/users/:id/activity` | `user:read` + `audit:read` |
| POST | `/api/v1/admin/users/:id/lock` | `user:lock` |
| PUT | `/api/v1/admin/users/:id/roles` | `user:assign_role` |
| POST | `/api/v1/admin/users/:id/unlock` | `user:lock` |
| POST | `/api/v1/auth/change-password` | `profile:update_own` |
| POST | `/api/v1/auth/forgot-password` | Public |
| POST | `/api/v1/auth/login` | Public |
| POST | `/api/v1/auth/logout` | Public |
| POST | `/api/v1/auth/logout-all` | Đăng nhập |
| GET | `/api/v1/auth/me` | Đăng nhập |
| POST | `/api/v1/auth/refresh` | Public |
| POST | `/api/v1/auth/register` | Public |
| POST | `/api/v1/auth/reset-password` | Public |
| GET | `/api/v1/me/favorites` | `favorite:manage_own` |
| DELETE | `/api/v1/me/favorites/:productId` | `favorite:manage_own` |
| PUT | `/api/v1/me/favorites/:productId` | `favorite:manage_own` |
| GET | `/api/v1/me/favorites/ids` | `favorite:manage_own` |
| GET | `/api/v1/me/profile` | Đăng nhập |
| PATCH | `/api/v1/me/profile` | `profile:update_own` |

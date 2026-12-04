-- Chạy một lần khi volume Postgres được tạo lần đầu.
-- unaccent: tìm kiếm tiếng Việt không dấu; pg_trgm: tìm gần đúng (trigram, GIN index).
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

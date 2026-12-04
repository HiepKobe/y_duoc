-- Bootstrap: extension + hàm chuẩn hóa tiếng Việt (DATABASE_DESIGN §5.1, §6).
-- Phải chạy TRƯỚC khi tạo bảng vì các cột generated dùng vi_normalize().
CREATE EXTENSION IF NOT EXISTS unaccent;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS citext;
--> statement-breakpoint
-- unaccent() là STABLE nên không dùng được trong generated column / index.
-- Bọc lại với dictionary chỉ định rõ để đánh dấu IMMUTABLE.
CREATE OR REPLACE FUNCTION immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
--> statement-breakpoint
-- Phải khớp với normalizeVi() trong @yduoc/shared: bỏ dấu, đ→d, chữ thường,
-- gộp mọi ký tự không phải [a-z0-9] thành 1 khoảng trắng, trim.
CREATE OR REPLACE FUNCTION vi_normalize(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$
    SELECT btrim(regexp_replace(
      lower(immutable_unaccent(translate($1, 'đĐ', 'dD'))),
      '[^a-z0-9]+', ' ', 'g'))
  $$;
--> statement-breakpoint
-- array_to_string() là STABLE (do hàm output của kiểu phần tử); với text[] thì an toàn để IMMUTABLE.
CREATE OR REPLACE FUNCTION immutable_array_to_string(text[], text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT array_to_string($1, $2) $$;

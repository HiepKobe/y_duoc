-- Hàm và trigger viết tay (DATABASE_DESIGN §6).

-- 1) updated_at tự động cho mọi bảng có cột updated_at.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
--> statement-breakpoint
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND t.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format(
      'CREATE OR REPLACE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      r.table_name || '_set_updated_at', r.table_name);
  END LOOP;
END $$;
--> statement-breakpoint
-- 2) Dựng lại dòng product_search cho một sản phẩm (gọi trong cùng transaction với thay đổi).
--    search_text gồm: tên, tên thương mại, mã, số đăng ký, hoạt chất (+ tên khác), nhà sản xuất,
--    danh mục (kèm danh mục cha), dạng bào chế, công dụng/chỉ định (cắt 2.000 ký tự).
CREATE OR REPLACE FUNCTION refresh_product_search(p_id uuid) RETURNS void
  LANGUAGE sql AS $$
  INSERT INTO product_search (product_id, name_norm, code_norm, search_text, updated_at)
  SELECT
    p.id,
    vi_normalize(concat_ws(' ', p.name, p.trade_name)),
    vi_normalize(concat_ws(' ', p.code, p.registration_number)),
    vi_normalize(concat_ws(' ',
      p.name, p.trade_name, p.code, p.registration_number,
      (SELECT string_agg(concat_ws(' ', i.name, i.name_en, array_to_string(i.other_names, ' ')), ' ')
         FROM product_ingredients pi JOIN ingredients i ON i.id = pi.ingredient_id
        WHERE pi.product_id = p.id AND i.deleted_at IS NULL),
      (SELECT m.name FROM manufacturers m WHERE m.id = p.manufacturer_id AND m.deleted_at IS NULL),
      (SELECT string_agg(DISTINCT anc.name, ' ')
         FROM product_categories pc
         JOIN categories c ON c.id = pc.category_id AND c.deleted_at IS NULL
         JOIN categories anc ON c.path LIKE anc.path || '%' AND anc.deleted_at IS NULL
        WHERE pc.product_id = p.id),
      (SELECT df.name FROM dosage_forms df WHERE df.id = p.dosage_form_id),
      (SELECT left(string_agg(f.content_text, ' '), 2000)
         FROM product_facts f
        WHERE f.product_id = p.id AND f.fact_type IN ('CLAIMED_USES', 'INDICATIONS'))
    )),
    now()
  FROM products p
  WHERE p.id = p_id
  ON CONFLICT (product_id) DO UPDATE SET
    name_norm = EXCLUDED.name_norm,
    code_norm = EXCLUDED.code_norm,
    search_text = EXCLUDED.search_text,
    updated_at = now();
$$;

import { createRequire } from 'node:module';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { slugifyVi } from '@yduoc/shared';
import { v7 as uuidv7 } from 'uuid';
import type { Db } from '../database.module.js';
import { administrationRoutes, categories, countries, dosageForms } from '../schema/index.js';

const require = createRequire(import.meta.url);

/**
 * Danh mục tham chiếu (taxonomy) – không phải thông tin y khoa về một sản phẩm cụ thể.
 * Tên quốc gia lấy từ gói i18n-iso-countries (dữ liệu ISO 3166-1, bản dịch CLDR).
 */
export async function seedCountries(db: Db): Promise<number> {
  const lib = require('i18n-iso-countries') as {
    registerLocale(locale: unknown): void;
    getNames(lang: string, opts?: { select: 'official' | 'alias' | 'all' }): Record<string, string>;
  };
  lib.registerLocale(require('i18n-iso-countries/langs/vi.json'));
  lib.registerLocale(require('i18n-iso-countries/langs/en.json'));
  const vi = lib.getNames('vi', { select: 'official' });
  const en = lib.getNames('en', { select: 'official' });
  const rows = Object.keys(en)
    .filter((code) => /^[A-Z]{2}$/.test(code))
    .map((code) => ({
      code,
      nameVi: (vi[code] ?? en[code] ?? code).slice(0, 100),
      nameEn: (en[code] ?? code).slice(0, 100),
    }));
  await db
    .insert(countries)
    .values(rows)
    .onConflictDoUpdate({
      target: countries.code,
      set: { nameVi: sql`excluded.name_vi`, nameEn: sql`excluded.name_en` },
    });
  return rows.length;
}

/** Dạng bào chế (thuật ngữ dược học phổ thông). */
export const DOSAGE_FORMS = [
  'Viên nén',
  'Viên nén bao phim',
  'Viên nang cứng',
  'Viên nang mềm',
  'Viên sủi',
  'Viên ngậm',
  'Thuốc bột',
  'Thuốc cốm',
  'Siro',
  'Dung dịch uống',
  'Hỗn dịch uống',
  'Dung dịch tiêm',
  'Bột pha tiêm',
  'Thuốc mỡ',
  'Kem bôi da',
  'Gel bôi',
  'Thuốc nhỏ mắt',
  'Thuốc nhỏ mũi',
  'Thuốc xịt',
  'Miếng dán',
  'Viên đặt',
  'Trà túi lọc',
  'Cao lỏng',
];

/** Đường dùng. */
export const ROUTES = [
  'Uống',
  'Ngậm dưới lưỡi',
  'Tiêm tĩnh mạch',
  'Tiêm bắp',
  'Tiêm dưới da',
  'Dùng ngoài da',
  'Nhỏ mắt',
  'Nhỏ mũi',
  'Hít / xịt đường hô hấp',
  'Đặt trực tràng',
  'Đặt âm đạo',
];

async function seedLookup(db: Db, table: typeof dosageForms, names: string[]): Promise<number> {
  await db
    .insert(table)
    .values(names.map((name, i) => ({ name, slug: slugifyVi(name, 120), sortOrder: (i + 1) * 10 })))
    .onConflictDoNothing();
  return names.length;
}

export const seedDosageForms = (db: Db) => seedLookup(db, dosageForms, DOSAGE_FORMS);
export const seedRoutes = (db: Db) => seedLookup(db, administrationRoutes, ROUTES);

interface CategoryNode {
  name: string;
  children?: CategoryNode[];
}

/** Cây danh mục điều hướng (tối đa 3 cấp). */
export const CATEGORY_TREE: CategoryNode[] = [
  {
    name: 'Thuốc',
    children: [
      { name: 'Giảm đau, hạ sốt' },
      { name: 'Hô hấp' },
      { name: 'Tiêu hóa' },
      { name: 'Tim mạch' },
      { name: 'Da liễu' },
      { name: 'Mắt, tai, mũi, họng' },
      { name: 'Vitamin và khoáng chất (thuốc)' },
    ],
  },
  {
    name: 'Thực phẩm chức năng',
    children: [
      { name: 'Bổ sung vitamin, khoáng chất' },
      { name: 'Hỗ trợ tiêu hóa' },
      { name: 'Hỗ trợ xương khớp' },
    ],
  },
  {
    name: 'Dược liệu – Đông y',
    children: [{ name: 'Dược liệu' }, { name: 'Thuốc đông y, thuốc từ dược liệu' }],
  },
  {
    name: 'Thiết bị y tế',
    children: [
      { name: 'Thiết bị đo, theo dõi sức khỏe' },
      { name: 'Dụng cụ sơ cứu' },
      { name: 'Vật tư tiêu hao' },
    ],
  },
  {
    name: 'Chăm sóc cá nhân',
    children: [
      { name: 'Chăm sóc da' },
      { name: 'Chăm sóc răng miệng' },
      { name: 'Vệ sinh cá nhân' },
    ],
  },
];

/** Tạo cây danh mục nếu chưa có (theo slug); trả về map slug → id. */
export async function seedCategories(db: Db): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const visit = async (
    nodes: CategoryNode[],
    parent: { id: string; path: string; depth: number } | null,
  ) => {
    for (const [i, node] of nodes.entries()) {
      const slug = slugifyVi(node.name, 180);
      const [existing] = await db
        .select({ id: categories.id, path: categories.path, depth: categories.depth })
        .from(categories)
        .where(and(eq(categories.slug, slug), isNull(categories.deletedAt)));
      let current = existing;
      if (!current) {
        const id = uuidv7();
        const path = `${parent?.path ?? '/'}${id}/`;
        const depth = (parent?.depth ?? 0) + 1;
        await db.insert(categories).values({
          id,
          parentId: parent?.id ?? null,
          name: node.name,
          slug,
          sortOrder: (i + 1) * 10,
          path,
          depth,
        });
        current = { id, path, depth };
      }
      ids.set(slug, current.id);
      if (node.children) await visit(node.children, current);
    }
  };
  await visit(CATEGORY_TREE, null);
  return ids;
}

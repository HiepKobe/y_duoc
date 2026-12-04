import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { inject } from 'vitest';
import { PERMISSIONS, SAMPLE_MEDICAL_TEXT } from '@yduoc/shared';
import * as schema from '../src/database/schema/index.js';
import { runSeed } from '../src/database/seed/index.js';
import { TEST_SUPER_ADMIN } from './setup/constants.js';

describe('Database & seed (e2e)', () => {
  const pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 2 });
  const db = drizzle(pool, { schema });
  afterAll(() => pool.end());

  const count = async (query: ReturnType<typeof sql>) => {
    const res = await db.execute<{ n: number }>(query);
    return Number(res.rows[0]?.n);
  };

  it('DB-01: extension cần thiết đã cài, seed chạy lại không nhân bản dữ liệu', async () => {
    const ext = await db.execute<{ extname: string }>(sql`select extname from pg_extension`);
    expect(ext.rows.map((r) => r.extname)).toEqual(expect.arrayContaining(['unaccent', 'pg_trgm']));
    const before = await count(
      sql`select (select count(*) from products) + (select count(*) from role_permissions) + (select count(*) from categories) as n`,
    );
    await runSeed(db, { superAdmin: TEST_SUPER_ADMIN, sampleData: true });
    const after = await count(
      sql`select (select count(*) from products) + (select count(*) from role_permissions) + (select count(*) from categories) as n`,
    );
    expect(after).toBe(before);
  });

  it('RBAC: 6 vai trò, SUPER_ADMIN có mọi quyền, ADMIN không có quyền verify', async () => {
    // (các file test khác có thể tạo thêm role không phải hệ thống)
    expect(await count(sql`select count(*) as n from roles where is_system`)).toBe(6);
    const all = await count(
      sql`select count(*) as n from permissions where code in ${sql.raw(`(${PERMISSIONS.map((p) => `'${p}'`).join(',')})`)}`,
    );
    expect(all).toBe(PERMISSIONS.length);
    expect(
      await count(
        sql`select count(*) as n from role_permissions rp join roles r on r.id = rp.role_id
            join permissions p on p.id = rp.permission_id
            where r.code = 'SUPER_ADMIN' and p.code in ${sql.raw(`(${PERMISSIONS.map((p) => `'${p}'`).join(',')})`)}`,
      ),
    ).toBe(all);
    expect(
      await count(sql`select count(*) as n from role_permissions rp join roles r on r.id = rp.role_id
                      join permissions p on p.id = rp.permission_id where r.code = 'ADMIN' and p.action = 'verify'`),
    ).toBe(0);
  });

  it('SUPER_ADMIN lấy từ env, mật khẩu được hash argon2id', async () => {
    const res = await db.execute<{ password_hash: string }>(
      sql`select password_hash from users where email = ${TEST_SUPER_ADMIN.email}`,
    );
    expect(res.rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
  });

  it('DB-04: dữ liệu mẫu có [MẪU], fact chỉ chứa câu chuẩn, không có số đăng ký/hàm lượng', async () => {
    for (const table of ['products', 'ingredients', 'diseases', 'manufacturers', 'data_sources']) {
      expect(
        await count(
          sql.raw(`select count(*) as n from ${table} where is_sample and name not like '[MẪU]%'`),
        ),
      ).toBe(0);
    }
    expect(
      await count(
        sql`select count(*) as n from articles where is_sample and title not like '[MẪU]%'`,
      ),
    ).toBe(0);
    expect(
      await count(
        sql`select count(*) as n from products where is_sample and registration_number is not null`,
      ),
    ).toBe(0);
    expect(
      await count(sql`select count(*) as n from product_ingredients pi join products p on p.id = pi.product_id
                where p.is_sample and (pi.strength_value is not null or pi.strength_text is not null)`),
    ).toBe(0);
    expect(
      await count(sql`select count(*) as n from product_facts f join products p on p.id = f.product_id
                       where p.is_sample and f.content_text <> ${SAMPLE_MEDICAL_TEXT}`),
    ).toBe(0);
    expect(
      await count(
        sql`select count(*) as n from products where is_sample and verification_status = 'VERIFIED'`,
      ),
    ).toBe(0);
  });

  it('DB-02: CHECK chặn is_sample thiếu tiền tố và VERIFIED thiếu người duyệt', async () => {
    await expect(
      db.execute(
        sql`insert into products (code, name, slug, product_type, is_sample) values ('X-CK1', 'Không tiền tố', 'x-ck1', 'DRUG', true)`,
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        sql`insert into products (code, name, slug, product_type, verification_status) values ('X-CK2', 'Sản phẩm', 'x-ck2', 'DRUG', 'VERIFIED')`,
      ),
    ).rejects.toThrow();
  });

  it('vi_normalize bỏ dấu tiếng Việt', async () => {
    const res = await db.execute<{ v: string }>(
      sql`select vi_normalize('Thuốc hạ sốt ĐÔNG Y') as v`,
    );
    expect(res.rows[0]?.v).toBe('thuoc ha sot dong y');
  });
});

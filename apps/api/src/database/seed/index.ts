import type { Db } from '../database.module.js';
import { seedRbac } from './rbac.js';
import { seedCategories, seedCountries, seedDosageForms, seedRoutes } from './reference.js';
import { seedSampleData } from './sample.js';
import { DEMO_ACCOUNTS, ensureAccount, validateSeedAccount, type SeedAccount } from './users.js';

export interface SeedOptions {
  superAdmin: { email: string; password: string; fullName?: string };
  demoPassword?: string | undefined;
  sampleData: boolean;
  log?: (message: string) => void;
}

/** Seed idempotent: chạy lại nhiều lần không nhân bản dữ liệu. */
export async function runSeed(db: Db, options: SeedOptions): Promise<void> {
  const log = options.log ?? (() => undefined);
  const accounts: SeedAccount[] = [
    {
      email: options.superAdmin.email,
      password: options.superAdmin.password,
      fullName: options.superAdmin.fullName ?? 'Quản trị hệ thống',
      role: 'SUPER_ADMIN',
    },
    ...(options.demoPassword
      ? DEMO_ACCOUNTS.map((a) => ({ ...a, password: options.demoPassword as string }))
      : []),
  ];
  const errors = accounts.flatMap(validateSeedAccount);
  if (errors.length) throw new Error(`Tài khoản seed không hợp lệ:\n- ${errors.join('\n- ')}`);

  const rbac = await seedRbac(db);
  log(`RBAC: ${rbac.permissions} quyền, ${rbac.roles} vai trò`);
  for (const account of accounts) {
    log(`Tài khoản ${account.email} (${account.role}): ${await ensureAccount(db, account)}`);
  }
  log(`Quốc gia: ${await seedCountries(db)}`);
  log(`Dạng bào chế: ${await seedDosageForms(db)}, đường dùng: ${await seedRoutes(db)}`);
  const categoryIds = await seedCategories(db);
  log(`Danh mục: ${categoryIds.size}`);
  if (options.sampleData) {
    const s = await seedSampleData(db, categoryIds);
    log(
      `Dữ liệu mẫu [MẪU]: ${s.products} sản phẩm, ${s.ingredients} hoạt chất, ${s.diseases} bệnh lý, ` +
        `${s.manufacturers} nhà sản xuất, ${s.articles} bài viết`,
    );
  }
}

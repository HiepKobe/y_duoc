import { and, eq, isNull } from 'drizzle-orm';
import { emailSchema, passwordContainsEmail, passwordSchema, type RoleCode } from '@yduoc/shared';
import { hashPassword } from '../../common/utils/password.js';
import type { Db } from '../database.module.js';
import { roles, userRoles, users } from '../schema/index.js';

export interface SeedAccount {
  email: string;
  password: string;
  fullName: string;
  role: RoleCode;
}

/** Kiểm tra tài khoản seed theo cùng chính sách mật khẩu của hệ thống. */
export function validateSeedAccount(account: SeedAccount): string[] {
  const errors: string[] = [];
  const email = emailSchema.safeParse(account.email);
  if (!email.success) errors.push(`${account.email}: email không hợp lệ`);
  const pw = passwordSchema.safeParse(account.password);
  if (!pw.success)
    errors.push(`${account.email}: ${pw.error.issues.map((i) => i.message).join('; ')}`);
  if (passwordContainsEmail(account.password, account.email))
    errors.push(`${account.email}: mật khẩu chứa email`);
  return errors;
}

/**
 * Tạo tài khoản nếu chưa có và đảm bảo có role. Tài khoản đã tồn tại: KHÔNG đổi mật khẩu
 * (seed chạy lại không ghi đè mật khẩu người dùng đã đổi).
 */
export async function ensureAccount(db: Db, account: SeedAccount): Promise<'created' | 'exists'> {
  const email = account.email.toLowerCase();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.code, account.role));
  if (!role) throw new Error(`Chưa có role ${account.role} (chạy seed RBAC trước)`);
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)));
  let userId = existing?.id;
  if (!userId) {
    const [created] = await db
      .insert(users)
      .values({
        email,
        fullName: account.fullName,
        passwordHash: await hashPassword(account.password),
        emailVerifiedAt: new Date(),
      })
      .returning({ id: users.id });
    if (!created) throw new Error(`Không tạo được tài khoản ${email}`);
    userId = created.id;
  }
  await db.insert(userRoles).values({ userId, roleId: role.id }).onConflictDoNothing();
  return existing ? 'exists' : 'created';
}

export const DEMO_ACCOUNTS: readonly Omit<SeedAccount, 'password'>[] = [
  { email: 'staff-admin@example.com', fullName: '[Demo] Quản trị viên', role: 'ADMIN' },
  { email: 'pharmacist@example.com', fullName: '[Demo] Dược sĩ kiểm duyệt', role: 'PHARMACIST' },
  { email: 'editor@example.com', fullName: '[Demo] Biên tập viên', role: 'EDITOR' },
  { email: 'user@example.com', fullName: '[Demo] Người dùng', role: 'USER' },
];

import { Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { InjectDb, type Db, type DbExecutor } from '../database/database.module.js';
import {
  mediaFiles,
  passwordResetTokens,
  permissions,
  refreshTokens,
  rolePermissions,
  roles,
  userRoles,
  users,
} from '../database/schema/index.js';

export type UserStatus = (typeof users.$inferSelect)['status'];

export interface AuthStateRow {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  deleted: boolean;
  tokenVersion: number;
  roles: string[];
  level: number;
  permissions: string[];
}

export type RefreshTokenRow = typeof refreshTokens.$inferSelect;

@Injectable()
export class AuthRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async findCredentialsByEmail(email: string) {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        passwordHash: users.passwordHash,
        status: users.status,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);
    return row;
  }

  async findCredentialsById(id: string, db: DbExecutor = this.db) {
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        status: users.status,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
    return row;
  }

  /** Trạng thái xác thực + role + permission (hợp các role) của user. */
  async loadAuthState(userId: string): Promise<AuthStateRow | undefined> {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        status: users.status,
        deletedAt: users.deletedAt,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return undefined;
    const [roleRows, permRows] = await Promise.all([
      this.db
        .select({ code: roles.code, level: roles.level })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(eq(userRoles.userId, userId)),
      this.db
        .selectDistinct({ code: permissions.code })
        .from(userRoles)
        .innerJoin(rolePermissions, eq(rolePermissions.roleId, userRoles.roleId))
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(eq(userRoles.userId, userId)),
    ]);
    roleRows.sort((a, b) => b.level - a.level);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      deleted: user.deletedAt !== null,
      tokenVersion: user.tokenVersion,
      roles: roleRows.map((r) => r.code),
      level: roleRows[0]?.level ?? 0,
      permissions: permRows.map((p) => p.code).sort(),
    };
  }

  async profile(userId: string) {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        avatarMediaId: users.avatarMediaId,
        avatarKey: mediaFiles.storageKey,
        avatarVariants: mediaFiles.variants,
      })
      .from(users)
      .leftJoin(mediaFiles, eq(mediaFiles.id, users.avatarMediaId))
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row;
  }

  async emailExists(email: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);
    return !!row;
  }

  async insertUser(db: DbExecutor, values: typeof users.$inferInsert) {
    const [row] = await db
      .insert(users)
      .values(values)
      .returning({ id: users.id, email: users.email, fullName: users.fullName });
    if (!row) throw new Error('Không tạo được tài khoản');
    return row;
  }

  async roleIdByCode(db: DbExecutor, code: string): Promise<string | undefined> {
    const [row] = await db.select({ id: roles.id }).from(roles).where(eq(roles.code, code));
    return row?.id;
  }

  async addRole(db: DbExecutor, userId: string, roleId: string): Promise<void> {
    await db.insert(userRoles).values({ userId, roleId }).onConflictDoNothing();
  }

  async touchLogin(db: DbExecutor, userId: string): Promise<void> {
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
  }

  /** Đổi mật khẩu + tăng token_version (mọi access token cũ mất hiệu lực). */
  async setPassword(db: DbExecutor, userId: string, passwordHash: string): Promise<number> {
    const [row] = await db
      .update(users)
      .set({
        passwordHash,
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({ tokenVersion: users.tokenVersion });
    return row?.tokenVersion ?? 0;
  }

  async bumpTokenVersion(db: DbExecutor, userId: string): Promise<void> {
    await db
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, userId));
  }

  /* ---------------- Refresh token ---------------- */

  async insertRefreshToken(db: DbExecutor, values: typeof refreshTokens.$inferInsert) {
    const [row] = await db.insert(refreshTokens).values(values).returning();
    if (!row) throw new Error('Không tạo được phiên');
    return row;
  }

  /** Khóa dòng để hai request refresh đồng thời không cùng rotate một token. */
  async findRefreshTokenForUpdate(db: DbExecutor, tokenHash: string) {
    const [row] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .for('update')
      .limit(1);
    return row;
  }

  async findRefreshToken(tokenHash: string) {
    const [row] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    return row;
  }

  async markReplaced(db: DbExecutor, id: string, replacedById: string): Promise<void> {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedById })
      .where(eq(refreshTokens.id, id));
  }

  async revokeFamily(db: DbExecutor, familyId: string): Promise<number> {
    const rows = await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length;
  }

  /** Thu hồi mọi phiên của user, trừ các family trong `keepFamilies`. */
  async revokeAllSessions(
    db: DbExecutor,
    userId: string,
    keepFamilies: string[] = [],
  ): Promise<number> {
    const rows = await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
          keepFamilies.length
            ? sql`${refreshTokens.familyId} NOT IN (${sql.join(
                keepFamilies.map((f) => sql`${f}::uuid`),
                sql`, `,
              )})`
            : undefined,
        ),
      )
      .returning({ id: refreshTokens.id });
    return rows.length;
  }

  async revokeAllSessionsOfUsers(db: DbExecutor, userIds: string[]): Promise<void> {
    if (!userIds.length) return;
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(inArray(refreshTokens.userId, userIds), isNull(refreshTokens.revokedAt)));
  }

  /* ---------------- Đặt lại mật khẩu ---------------- */

  async insertResetToken(db: DbExecutor, values: typeof passwordResetTokens.$inferInsert) {
    await db.insert(passwordResetTokens).values(values);
  }

  /** Vô hiệu các token đặt lại còn hiệu lực (mỗi lần yêu cầu mới chỉ token mới nhất dùng được). */
  async invalidateResetTokens(db: DbExecutor, userId: string): Promise<void> {
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
  }

  /** Tiêu thụ token một lần: chỉ thành công nếu chưa dùng và chưa hết hạn (atomic). */
  async consumeResetToken(db: DbExecutor, tokenHash: string): Promise<string | undefined> {
    const [row] = await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: passwordResetTokens.userId });
    return row?.userId;
  }
}

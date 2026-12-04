import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AdminUserListQuery } from '@yduoc/shared';
import { compact, escapeLike } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { roles, userRoles, users } from '../../database/schema/index.js';

/** Cột an toàn để trả ra ngoài (không có password_hash, token_version). */
export const userPublicColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  avatarMediaId: users.avatarMediaId,
  status: users.status,
  emailVerifiedAt: users.emailVerifiedAt,
  lastLoginAt: users.lastLoginAt,
  lockedReason: users.lockedReason,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

const SORT: Record<AdminUserListQuery['sort'], SQL> = {
  '-createdAt': desc(users.createdAt),
  email: asc(users.email),
  fullName: asc(users.fullName),
  '-lastLoginAt': sql`${users.lastLoginAt} DESC NULLS LAST`,
};

@Injectable()
export class UsersRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async list(query: AdminUserListQuery) {
    const like = query.q ? `%${escapeLike(query.q)}%` : undefined;
    const where = and(
      ...compact<SQL>([
        isNull(users.deletedAt),
        like
          ? or(sql`${users.email}::text ILIKE ${like}`, sql`${users.fullName} ILIKE ${like}`)
          : undefined,
        query.status ? eq(users.status, query.status) : undefined,
        query.role
          ? sql`EXISTS (SELECT 1 FROM ${userRoles} JOIN ${roles} ON ${roles.id} = ${userRoles.roleId}
                        WHERE ${userRoles.userId} = ${users.id} AND ${roles.code} = ${query.role})`
          : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select(userPublicColumns)
        .from(users)
        .where(where)
        .orderBy(SORT[query.sort], asc(users.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(users).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, db: DbExecutor = this.db) {
    const [row] = await db
      .select(userPublicColumns)
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
    return row;
  }

  async emailExists(email: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.email, email),
          isNull(users.deletedAt),
          exceptId ? ne(users.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async rolesOf(userIds: string[]): Promise<Map<string, { code: string; name: string }[]>> {
    const map = new Map<string, { code: string; name: string }[]>();
    if (!userIds.length) return map;
    const rows = await this.db
      .select({ userId: userRoles.userId, code: roles.code, name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(inArray(userRoles.userId, userIds))
      .orderBy(desc(roles.level));
    for (const r of rows) {
      const list = map.get(r.userId) ?? [];
      list.push({ code: r.code, name: r.name });
      map.set(r.userId, list);
    }
    return map;
  }

  async roleIdByCode(code: string, db: DbExecutor = this.db): Promise<string | undefined> {
    const [row] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.code, code))
      .limit(1);
    return row?.id;
  }

  async insert(db: DbExecutor, values: typeof users.$inferInsert) {
    const [row] = await db.insert(users).values(values).returning(userPublicColumns);
    return row as NonNullable<Awaited<ReturnType<UsersRepository['findById']>>>;
  }

  async update(db: DbExecutor, id: string, values: Partial<typeof users.$inferInsert>) {
    const [row] = await db
      .update(users)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning(userPublicColumns);
    return row as NonNullable<Awaited<ReturnType<UsersRepository['findById']>>>;
  }

  /** Role theo code (để kiểm tra luật gán role). */
  async rolesByCodes(codes: string[], db: DbExecutor = this.db) {
    if (!codes.length) return [];
    return db
      .select({
        id: roles.id,
        code: roles.code,
        level: roles.level,
        isAssignable: roles.isAssignable,
      })
      .from(roles)
      .where(inArray(roles.code, codes));
  }

  /** Role hiện tại của user kèm level (dùng cho luật chống nâng quyền). */
  async roleDetailsOf(userId: string, db: DbExecutor = this.db) {
    return db
      .select({
        id: roles.id,
        code: roles.code,
        level: roles.level,
        isAssignable: roles.isAssignable,
      })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId));
  }

  async removeRoles(db: DbExecutor, userId: string, roleIds: string[]): Promise<void> {
    if (!roleIds.length) return;
    await db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), inArray(userRoles.roleId, roleIds)));
  }

  /**
   * Khóa (FOR UPDATE) và trả id các SUPER_ADMIN đang hoạt động – chống mất chủ hệ thống
   * khi hai thao tác đồng thời (RBAC_DESIGN §4.1 luật 5).
   */
  async lockActiveSuperAdmins(db: DbExecutor): Promise<string[]> {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(
        and(eq(roles.code, 'SUPER_ADMIN'), eq(users.status, 'ACTIVE'), isNull(users.deletedAt)),
      )
      .for('update', { of: users });
    return rows.map((r) => r.id);
  }

  async bumpTokenVersion(db: DbExecutor, userId: string): Promise<void> {
    await db
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, userId));
  }

  async addRole(
    db: DbExecutor,
    userId: string,
    roleId: string,
    assignedBy: string | null,
  ): Promise<void> {
    await db.insert(userRoles).values({ userId, roleId, assignedBy }).onConflictDoNothing();
  }
}

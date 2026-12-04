import { Injectable } from '@nestjs/common';
import { asc, count, desc, eq, inArray } from 'drizzle-orm';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { permissions, rolePermissions, roles, userRoles } from '../../database/schema/index.js';

export type RoleRow = typeof roles.$inferSelect;

@Injectable()
export class RolesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async list() {
    const [roleRows, links, counts] = await Promise.all([
      this.db.select().from(roles).orderBy(desc(roles.level), asc(roles.code)),
      this.db
        .select({ roleId: rolePermissions.roleId, code: permissions.code })
        .from(rolePermissions)
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId)),
      this.db
        .select({ roleId: userRoles.roleId, value: count() })
        .from(userRoles)
        .groupBy(userRoles.roleId),
    ]);
    return roleRows.map((r) => ({
      ...r,
      permissions: links
        .filter((l) => l.roleId === r.id)
        .map((l) => l.code)
        .sort(),
      userCount: counts.find((c) => c.roleId === r.id)?.value ?? 0,
    }));
  }

  async permissions() {
    return this.db
      .select()
      .from(permissions)
      .orderBy(asc(permissions.resource), asc(permissions.action));
  }

  async findById(id: string, db: DbExecutor = this.db): Promise<RoleRow | undefined> {
    const [row] = await db.select().from(roles).where(eq(roles.id, id)).limit(1);
    return row;
  }

  async codeExists(code: string): Promise<boolean> {
    const [row] = await this.db.select({ id: roles.id }).from(roles).where(eq(roles.code, code));
    return !!row;
  }

  async permissionsByCodes(codes: string[]) {
    if (!codes.length) return [];
    return this.db
      .select({ id: permissions.id, code: permissions.code })
      .from(permissions)
      .where(inArray(permissions.code, codes));
  }

  async permissionCodesOf(roleId: string, db: DbExecutor = this.db): Promise<string[]> {
    const rows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(eq(rolePermissions.roleId, roleId));
    return rows.map((r) => r.code).sort();
  }

  async insert(db: DbExecutor, values: typeof roles.$inferInsert): Promise<RoleRow> {
    const [row] = await db.insert(roles).values(values).returning();
    if (!row) throw new Error('Không tạo được vai trò');
    return row;
  }

  async update(db: DbExecutor, id: string, values: Partial<typeof roles.$inferInsert>) {
    const [row] = await db
      .update(roles)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(roles.id, id))
      .returning();
    return row as RoleRow;
  }

  async replacePermissions(db: DbExecutor, roleId: string, permissionIds: string[]) {
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    if (permissionIds.length) {
      await db
        .insert(rolePermissions)
        .values(permissionIds.map((permissionId) => ({ roleId, permissionId })));
    }
  }

  async userIdsWithRole(roleId: string, db: DbExecutor = this.db): Promise<string[]> {
    const rows = await db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .where(eq(userRoles.roleId, roleId));
    return rows.map((r) => r.userId);
  }

  async delete(db: DbExecutor, id: string): Promise<void> {
    await db.delete(roles).where(eq(roles.id, id));
  }
}

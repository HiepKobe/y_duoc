import {
  PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  ROLE_DEFAULTS,
  ROLE_DEFINITIONS,
  parsePermission,
} from '@yduoc/shared';
import type { Db } from '../database.module.js';
import { permissions, rolePermissions, roles } from '../schema/index.js';

/**
 * Đồng bộ quyền và vai trò hệ thống theo ma trận RBAC_DESIGN (idempotent).
 * Quyền mặc định của vai trò hệ thống được bổ sung nếu thiếu; không xóa quyền admin đã thêm tay.
 */
export async function seedRbac(db: Db): Promise<{ permissions: number; roles: number }> {
  await db.transaction(async (tx) => {
    await tx
      .insert(permissions)
      .values(
        PERMISSIONS.map((code) => ({
          code,
          ...parsePermission(code),
          description: PERMISSION_DESCRIPTIONS[code] ?? null,
        })),
      )
      .onConflictDoNothing({ target: permissions.code });

    for (const def of ROLE_DEFINITIONS) {
      await tx
        .insert(roles)
        .values({
          code: def.code,
          name: def.name,
          description: def.description,
          level: def.level,
          isSystem: true,
          isAssignable: def.assignable,
        })
        .onConflictDoUpdate({
          target: roles.code,
          set: {
            name: def.name,
            description: def.description,
            level: def.level,
            isSystem: true,
            isAssignable: def.assignable,
          },
        });
    }

    const roleRows = await tx.select({ id: roles.id, code: roles.code }).from(roles);
    const permRows = await tx
      .select({ id: permissions.id, code: permissions.code })
      .from(permissions);
    const permId = new Map(permRows.map((p) => [p.code, p.id]));
    for (const role of roleRows) {
      const defaults = ROLE_DEFAULTS[role.code as keyof typeof ROLE_DEFAULTS];
      if (!defaults?.length) continue;
      await tx
        .insert(rolePermissions)
        .values(
          defaults.map((code) => ({ roleId: role.id, permissionId: permId.get(code) as string })),
        )
        .onConflictDoNothing();
    }
  });
  return { permissions: PERMISSIONS.length, roles: ROLE_DEFINITIONS.length };
}

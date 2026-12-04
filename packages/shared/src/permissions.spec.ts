import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_DEFAULTS, parsePermission } from './permissions.js';

describe('Ma trận RBAC', () => {
  it('SUPER_ADMIN có mọi quyền; GUEST không có quyền nào', () => {
    expect(new Set(ROLE_DEFAULTS.SUPER_ADMIN)).toEqual(new Set(PERMISSIONS));
    expect(ROLE_DEFAULTS.GUEST).toEqual([]);
  });

  it('ADMIN không có quyền xác minh chuyên môn và quản lý vai trò', () => {
    expect(ROLE_DEFAULTS.ADMIN.filter((p) => p.endsWith(':verify') || p === 'role:manage')).toEqual(
      [],
    );
  });

  it('vai trò thấp là tập con quyền hợp lệ, không trùng', () => {
    for (const perms of Object.values(ROLE_DEFAULTS)) {
      expect(new Set(perms).size).toBe(perms.length);
      for (const p of perms) expect(PERMISSIONS).toContain(p);
    }
  });

  it('parsePermission', () => {
    expect(parsePermission('article_category:manage')).toEqual({
      resource: 'article_category',
      action: 'manage',
    });
  });
});

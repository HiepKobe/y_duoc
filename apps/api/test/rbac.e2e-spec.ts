import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { and, eq, inArray, ne } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { ROLE_CODES, ROLE_DEFAULTS, type RoleCode } from '@yduoc/shared';
import {
  permissions,
  rolePermissions,
  roles,
  userRoles,
  users,
} from '../src/database/schema/index.js';
import { REDIS } from '../src/redis/redis.module.js';
import { createTestApp, uniq, type TestApp, type TestUser } from './setup/app.js';
import { collectRoutes, concretePath, type RouteInfo } from './setup/routes.js';

const DOC_PATH = resolve(import.meta.dirname, '../../../docs/ENDPOINT_PERMISSIONS.md');

/** Bảng endpoint ghi / admin và quyền tương ứng (DoD GĐ3: liệt kê để kiểm chứng). */
function renderDoc(routes: RouteInfo[]): string {
  const guard = (r: RouteInfo) =>
    r.isPublic
      ? 'Public'
      : r.permissions.length
        ? r.permissions.map((p) => `\`${p}\``).join(' + ')
        : r.anyPermissions.length
          ? `một trong ${r.anyPermissions.map((p) => `\`${p}\``).join(', ')} (service kiểm tra tiếp)`
          : 'Đăng nhập';
  const rows = routes
    .filter((r) => r.method !== 'GET' || r.path.includes('/admin/') || !r.isPublic)
    .map((r) => `| ${r.method} | \`${r.path}\` | ${guard(r)} |`);
  return [
    '# Endpoint và quyền',
    '',
    '> Sinh tự động bởi `apps/api/test/rbac.e2e-spec.ts` (RB-02) từ metadata route – không sửa tay.',
    '> Cập nhật: `UPDATE_ENDPOINT_DOC=1 pnpm --filter @yduoc/api test:e2e`. Test thất bại nếu bảng lệch với code.',
    '> Phạm vi: mọi endpoint ghi dữ liệu (POST/PUT/PATCH/DELETE) và mọi endpoint đọc không công khai.',
    '',
    '| Method | Path | Quyền |',
    '| ------ | ---- | ----- |',
    ...rows,
    '',
  ].join('\n');
}

describe('Phân quyền RBAC (e2e)', () => {
  let t: TestApp;
  let routes: RouteInfo[];
  const byRole = new Map<RoleCode, TestUser>();

  beforeAll(async () => {
    t = await createTestApp();
    routes = collectRoutes(t.app);
    for (const role of ROLE_CODES) {
      if (role !== 'GUEST') byRole.set(role, await t.createUser([role], role));
    }
  });
  afterAll(() => t.close());

  it('RB-02: mọi route không @Public đều khai báo quyền; endpoint ghi công khai chỉ là auth', () => {
    expect(routes.length).toBeGreaterThan(90);
    const missing = routes.filter(
      (r) => !r.isPublic && !r.permissions.length && !r.anyPermissions.length && !r.authOnly,
    );
    expect(missing).toEqual([]);
    // Endpoint chỉ cần đăng nhập: /auth/*, /me/*
    expect(
      routes.filter((r) => r.authOnly).every((r) => /^\/api\/v1\/(auth|me)\//.test(r.path)),
    ).toBe(true);
    // Endpoint ghi công khai: chỉ đăng ký / đăng nhập / phiên / mật khẩu
    const publicWrites = routes.filter((r) => r.isPublic && r.method !== 'GET');
    expect(publicWrites.every((r) => r.path.startsWith('/api/v1/auth/'))).toBe(true);
    // Mọi route /admin/* cần permission cụ thể
    expect(
      routes
        .filter((r) => r.path.startsWith('/api/v1/admin/'))
        .every((r) => r.permissions.length || r.anyPermissions.length),
    ).toBe(true);

    const doc = renderDoc(routes);
    if (process.env.UPDATE_ENDPOINT_DOC === '1') writeFileSync(DOC_PATH, doc);
    expect(readFileSync(DOC_PATH, 'utf8')).toBe(doc);
  });

  it('RB-01: ma trận role × endpoint đúng RBAC_DESIGN §4 (2xx/4xx nghiệp vụ hoặc 403)', async () => {
    const guarded = routes.filter(
      (r) => !r.isPublic && (r.permissions.length || r.anyPermissions.length),
    );
    expect(guarded.length).toBeGreaterThan(80);
    const failures: string[] = [];
    for (const route of guarded) {
      const path = concretePath(route.path);
      const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
      // GUEST (chưa đăng nhập) → 401
      const guest = await t.anon[method](path).send({});
      if (guest.status !== 401)
        failures.push(`GUEST ${route.method} ${route.path} → ${guest.status}`);

      for (const [role, user] of byRole) {
        const granted = new Set<string>(ROLE_DEFAULTS[role]);
        const allowed =
          route.permissions.every((p) => granted.has(p)) &&
          (!route.anyPermissions.length || route.anyPermissions.some((p) => granted.has(p)));
        const res = await user.http[method](path).send({});
        const ok = allowed ? res.status !== 401 && res.status !== 403 : res.status === 403;
        // GET danh sách (không tham số) khi được phép phải là 2xx
        const listOk =
          !allowed || route.method !== 'GET' || path !== route.path || res.status < 300;
        if (!ok || !listOk) {
          failures.push(
            `${role} ${route.method} ${route.path} → ${res.status} (kỳ vọng ${allowed ? 'được phép' : '403'})`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('RB-03: tự đổi role / tự khóa chính mình → 403 PRIVILEGE_ESCALATION; USER không gán được role', async () => {
    const admin = await t.createUser(['ADMIN'], 'rb03');
    const self = await admin.http
      .put(`/api/v1/admin/users/${admin.id}/roles`)
      .send({ roleCodes: ['SUPER_ADMIN'] })
      .expect(403);
    expect(self.body.error.code).toBe('PRIVILEGE_ESCALATION');
    await admin.http.post(`/api/v1/admin/users/${admin.id}/lock`).send({}).expect(403);
    const user = byRole.get('USER')!;
    const denied = await user.http
      .put(`/api/v1/admin/users/${user.id}/roles`)
      .send({ roleCodes: ['ADMIN'] })
      .expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('RB-04: ADMIN không gán ADMIN/SUPER_ADMIN, không sửa ADMIN khác; được quản lý role thấp hơn', async () => {
    const admin = await t.createUser(['ADMIN'], 'rb04');
    const otherAdmin = await t.createUser(['ADMIN'], 'rb04b');
    const editor = await t.createUser(['EDITOR'], 'rb04c');
    for (const roleCodes of [['ADMIN'], ['SUPER_ADMIN'], ['EDITOR', 'ADMIN']]) {
      const res = await admin.http
        .put(`/api/v1/admin/users/${editor.id}/roles`)
        .send({ roleCodes })
        .expect(403);
      expect(res.body.error.code).toBe('PRIVILEGE_ESCALATION');
    }
    await admin.http
      .patch(`/api/v1/admin/users/${otherAdmin.id}`)
      .send({ fullName: 'Đổi tên' })
      .expect(403);
    await admin.http.post(`/api/v1/admin/users/${otherAdmin.id}/lock`).send({}).expect(403);
    // tạo user có role cao hơn / ngang mình → 403
    await admin.http
      .post('/api/v1/admin/users')
      .send({ email: `rb04-${uniq()}@test.local`, fullName: 'Mới', roleCodes: ['ADMIN'] })
      .expect(403);

    const ok = await admin.http
      .put(`/api/v1/admin/users/${editor.id}/roles`)
      .send({ roleCodes: ['PHARMACIST'] })
      .expect(200);
    expect(ok.body.data.roles).toEqual(['PHARMACIST']);
    // bị gỡ role → token cũ hết hiệu lực (token_version)
    await editor.http.get('/api/v1/admin/products').expect(401);

    // SUPER_ADMIN gán được ADMIN
    await t.http
      .put(`/api/v1/admin/users/${editor.id}/roles`)
      .send({ roleCodes: ['ADMIN'] })
      .expect(200);
  });

  it('RB-05: không khóa / xóa / gỡ role SUPER_ADMIN đang hoạt động cuối cùng → 409', async () => {
    const target = await t.createUser(['SUPER_ADMIN'], 'rb05');
    const me = (await t.http.get('/api/v1/auth/me').expect(200)).body.data.user.id as string;
    // Giả lập: trong DB chỉ còn `target` là SUPER_ADMIN hoạt động, còn phiên của actor vẫn hợp lệ
    // (cache quyền chưa hết hạn) – tình huống tranh chấp mà luật 5 phải chặn.
    const others = (
      await t.db
        .select({ id: users.id })
        .from(users)
        .innerJoin(userRoles, eq(userRoles.userId, users.id))
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(
          and(eq(roles.code, 'SUPER_ADMIN'), eq(users.status, 'ACTIVE'), ne(users.id, target.id)),
        )
    ).map((r) => r.id);
    expect(others).toContain(me);
    await t.db.update(users).set({ status: 'LOCKED' }).where(inArray(users.id, others));
    try {
      const lock = await t.http.post(`/api/v1/admin/users/${target.id}/lock`).send({}).expect(409);
      expect(lock.body.error.message).toMatch(/cuối cùng/);
      await t.http.delete(`/api/v1/admin/users/${target.id}`).expect(409);
      await t.http
        .put(`/api/v1/admin/users/${target.id}/roles`)
        .send({ roleCodes: ['ADMIN'] })
        .expect(409);
    } finally {
      await t.db.update(users).set({ status: 'ACTIVE' }).where(inArray(users.id, others));
    }
    // còn SUPER_ADMIN khác hoạt động → được phép
    await t.http.post(`/api/v1/admin/users/${target.id}/lock`).send({}).expect(200);
  });

  it('RB-06: thêm permission cho role qua DB → hiệu lực sau khi cache hết hạn, không sửa code', async () => {
    const user = await t.createUser(['USER'], 'rb06');
    await user.http.get('/api/v1/admin/categories/tree').expect(403);

    const [userRole] = await t.db.select().from(roles).where(eq(roles.code, 'USER'));
    const [perm] = await t.db
      .select()
      .from(permissions)
      .where(eq(permissions.code, 'category:read'));
    const [custom] = await t.db
      .insert(permissions)
      .values({ code: `report_${uniq()}:read`, resource: `report_${uniq()}`, action: 'read' })
      .returning();
    await t.db.insert(rolePermissions).values([
      { roleId: userRole!.id, permissionId: perm!.id },
      { roleId: userRole!.id, permissionId: custom!.id },
    ]);
    try {
      // còn cache (TTL ngắn) → chưa đổi
      await user.http.get('/api/v1/admin/categories/tree').expect(403);
      const redis = t.app.get<Redis>(REDIS);
      expect(await redis.ttl(`user:auth:${user.id}`)).toBeLessThanOrEqual(60);
      await redis.del(`user:auth:${user.id}`); // = cache hết hạn
      await user.http.get('/api/v1/admin/categories/tree').expect(200);
      const me = await user.http.get('/api/v1/auth/me').expect(200);
      expect(me.body.data.permissions).toContain(custom!.code);
    } finally {
      await t.db
        .delete(rolePermissions)
        .where(
          and(
            eq(rolePermissions.roleId, userRole!.id),
            inArray(rolePermissions.permissionId, [perm!.id, custom!.id]),
          ),
        );
      await t.db.delete(permissions).where(eq(permissions.id, custom!.id));
      await t.app.get<Redis>(REDIS).del(`user:auth:${user.id}`);
    }
  });

  it('quản lý role: chỉ SUPER_ADMIN; role mới gán được, sửa ma trận có hiệu lực ngay; không xóa role hệ thống', async () => {
    const admin = byRole.get('ADMIN')!;
    await admin.http.get('/api/v1/admin/roles').expect(200);
    await admin.http
      .post('/api/v1/admin/roles')
      .send({ code: 'REVIEWER', name: 'Người xem', level: 20 })
      .expect(403);

    const code = `VIEWER_${uniq().toUpperCase()}`;
    // role:manage chỉ cho level cao nhất
    const escalate = await t.http
      .post('/api/v1/admin/roles')
      .send({ code, name: 'Thử', level: 30, permissionCodes: ['role:manage'] })
      .expect(403);
    expect(escalate.body.error.code).toBe('PRIVILEGE_ESCALATION');
    const created = await t.http
      .post('/api/v1/admin/roles')
      .send({ code, name: 'Chỉ xem sản phẩm', level: 30, permissionCodes: ['product:read'] })
      .expect(201);
    const viewer = await t.createUser([], 'viewer');
    await t.http
      .put(`/api/v1/admin/users/${viewer.id}/roles`)
      .send({ roleCodes: [code] })
      .expect(200);
    const token = await t.login(viewer.email, viewer.password);
    await t.as(token).get('/api/v1/admin/products').expect(200);
    await t.as(token).get('/api/v1/admin/articles').expect(403);
    await t.http
      .put(`/api/v1/admin/roles/${created.body.data.id}/permissions`)
      .send({ permissionCodes: ['product:read', 'article:read'] })
      .expect(200);
    await t.as(token).get('/api/v1/admin/articles').expect(200);

    // đang được gán → không xóa được; role hệ thống không xóa được
    await t.http.delete(`/api/v1/admin/roles/${created.body.data.id}`).expect(409);
    const list = await t.http.get('/api/v1/admin/roles').expect(200);
    const editorRole = (list.body.data as { id: string; code: string }[]).find(
      (r) => r.code === 'EDITOR',
    )!;
    await t.http.delete(`/api/v1/admin/roles/${editorRole.id}`).expect(409);
  });
});

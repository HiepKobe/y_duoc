import { eq, sql } from 'drizzle-orm';
import { auditLogs, products } from '../src/database/schema/index.js';
import { ConsoleMailService, MailService } from '../src/auth/mail/mail.service.js';
import { createTestApp, uniq, type TestApp, type TestUser } from './setup/app.js';

describe('Quy trình duyệt nội dung & audit (e2e)', () => {
  let t: TestApp;
  let editor: TestUser;
  let pharmacist: TestUser;
  let pharmacist2: TestUser;
  let admin: TestUser;
  let sourceId: string;
  let categoryId: string;

  beforeAll(async () => {
    t = await createTestApp();
    editor = await t.createUser(['EDITOR'], 'editor');
    pharmacist = await t.createUser(['PHARMACIST'], 'pharma');
    pharmacist2 = await t.createUser(['PHARMACIST'], 'pharma2');
    admin = await t.createUser(['ADMIN'], 'admin');
    const src = await t.http
      .post('/api/v1/admin/data-sources')
      .send({ name: `Nguồn WF ${uniq()}`, sourceType: 'REFERENCE', url: 'https://example.org/wf' })
      .expect(201);
    sourceId = src.body.data.id;
    const tree = await t.http.get('/api/v1/admin/categories/tree').expect(200);
    categoryId = (tree.body.data as { slug: string; children: { id: string }[] }[]).find(
      (c) => c.slug === 'thuoc',
    )!.children[0]!.id;
  });
  afterAll(() => t.close());

  /** EDITOR tạo sản phẩm nháp đủ điều kiện gửi duyệt. */
  async function draftProduct() {
    const created = await editor.http
      .post('/api/v1/admin/products')
      .send({
        name: `Sản phẩm WF ${uniq()}`,
        productType: 'DRUG',
        categoryIds: [categoryId],
        dataSourceId: sourceId,
      })
      .expect(201);
    const { id, slug } = created.body.data as { id: string; slug: string };
    await editor.http
      .put(`/api/v1/admin/products/${id}/facts/DESCRIPTION`)
      .send({ html: '<p>Mô tả kiểm thử</p>', dataSourceId: sourceId })
      .expect(200);
    return { id, slug };
  }

  it('WF-01: EDITOR tạo → gửi duyệt → PHARMACIST duyệt → PUBLISHED, verified_by/at đúng', async () => {
    const { id, slug } = await draftProduct();
    const submitted = await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200);
    expect(submitted.body.data.status).toBe('PENDING_REVIEW');
    const { revisionId } = submitted.body.data as { revisionId: string };
    // đang chờ duyệt → không sửa được, public chưa thấy
    await editor.http.patch(`/api/v1/admin/products/${id}`).send({ packaging: 'Hộp' }).expect(409);
    await t.anon.get(`/api/v1/products/${slug}`).expect(404);

    // EDITOR thấy yêu cầu của mình trong hàng đợi; PHARMACIST thấy mọi yêu cầu
    const queue = await editor.http.get('/api/v1/admin/reviews').expect(200);
    expect(queue.body.data.some((r: { id: string }) => r.id === revisionId)).toBe(true);
    const otherEditor = await t.createUser(['EDITOR'], 'editor2');
    const otherQueue = await otherEditor.http.get('/api/v1/admin/reviews').expect(200);
    expect(otherQueue.body.data.some((r: { id: string }) => r.id === revisionId)).toBe(false);
    await otherEditor.http.get(`/api/v1/admin/reviews/${revisionId}`).expect(404);
    const detail = await pharmacist.http.get(`/api/v1/admin/reviews/${revisionId}`).expect(200);
    expect(detail.body.data).toMatchObject({ kind: 'PUBLISH', entityType: 'PRODUCT' });
    expect(detail.body.data.proposed.facts[0].factType).toBe('DESCRIPTION');

    const approved = await pharmacist.http
      .post(`/api/v1/admin/reviews/${revisionId}/approve`)
      .send({
        note: 'Đã đối chiếu nguồn',
        verification: 'VERIFIED',
        facts: { DESCRIPTION: 'VERIFIED' },
      })
      .expect(200);
    expect(approved.body.data).toEqual({
      revisionId,
      status: 'APPROVED',
      entityStatus: 'PUBLISHED',
    });

    const [row] = await t.db.select().from(products).where(eq(products.id, id));
    expect(row).toMatchObject({
      status: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      verifiedBy: pharmacist.id,
      currentRevisionId: revisionId,
    });
    expect(row!.verifiedAt).toBeInstanceOf(Date);
    expect(row!.publishedAt).toBeInstanceOf(Date);
    const pub = await t.anon.get(`/api/v1/products/${slug}`).expect(200);
    expect(pub.body.data.facts.DESCRIPTION.provenance.verificationStatus).toBe('VERIFIED');
    // đã xử lý → không duyệt lại được
    await pharmacist2.http.post(`/api/v1/admin/reviews/${revisionId}/approve`).send({}).expect(409);
  });

  it('WF-02: EDITOR / ADMIN gọi approve → 403; PHARMACIST duyệt revision của chính mình → 403', async () => {
    const { id } = await draftProduct();
    const { revisionId } = (
      await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200)
    ).body.data as { revisionId: string };
    await editor.http.post(`/api/v1/admin/reviews/${revisionId}/approve`).send({}).expect(403);
    // ADMIN có publish nhưng không có verify (ASSUMPTIONS P-6)
    await admin.http.post(`/api/v1/admin/reviews/${revisionId}/approve`).send({}).expect(403);
    await editor.http.post(`/api/v1/admin/products/${id}/withdraw`).expect(200);

    // PHARMACIST gửi duyệt rồi tự duyệt → 403 (four-eyes)
    const own = await pharmacist.http.post(`/api/v1/admin/products/${id}/submit`).expect(200);
    const self = await pharmacist.http
      .post(`/api/v1/admin/reviews/${own.body.data.revisionId}/approve`)
      .send({})
      .expect(403);
    expect(self.body.error.message).toMatch(/tự duyệt/);
    // người khác (không phải người gửi) không rút lại được
    await editor.http.post(`/api/v1/admin/products/${id}/withdraw`).expect(403);
    await pharmacist2.http
      .post(`/api/v1/admin/reviews/${own.body.data.revisionId}/approve`)
      .send({})
      .expect(200);
  });

  it('WF-03: từ chối không có lý do → 400; có lý do → REJECTED, sửa và gửi lại được', async () => {
    const { id } = await draftProduct();
    const { revisionId } = (
      await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200)
    ).body.data as { revisionId: string };
    await pharmacist.http.post(`/api/v1/admin/reviews/${revisionId}/reject`).send({}).expect(400);
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${revisionId}/reject`)
      .send({ note: '  ' })
      .expect(400);
    const rejected = await pharmacist.http
      .post(`/api/v1/admin/reviews/${revisionId}/reject`)
      .send({ note: 'Thiếu nguồn cho thành phần' })
      .expect(200);
    expect(rejected.body.data.entityStatus).toBe('REJECTED');
    const fixed = await editor.http
      .patch(`/api/v1/admin/products/${id}`)
      .send({ packaging: 'Hộp 10 vỉ' })
      .expect(200);
    expect(fixed.body.data.status).toBe('REJECTED');
    const again = await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200);
    const detail = await pharmacist.http
      .get(`/api/v1/admin/reviews/${again.body.data.revisionId}`)
      .expect(200);
    expect(detail.body.data.revisionNo).toBe(2);
  });

  it('WF-04: sửa sản phẩm PUBLISHED → public giữ bản cũ tới khi duyệt revision', async () => {
    const { id, slug } = await draftProduct();
    const { revisionId: first } = (
      await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200)
    ).body.data as { revisionId: string };
    await pharmacist.http.post(`/api/v1/admin/reviews/${first}/approve`).send({}).expect(200);

    const edit = await editor.http
      .patch(`/api/v1/admin/products/${id}`)
      .send({ packaging: 'Hộp 3 vỉ x 10 viên' })
      .expect(202);
    const fact = await editor.http
      .put(`/api/v1/admin/products/${id}/facts/DESCRIPTION`)
      .send({ html: '<p>Mô tả đã sửa</p>', dataSourceId: sourceId })
      .expect(202);
    expect(fact.body.data.revisionId).toBe(edit.body.data.revisionId);

    const before = await t.anon.get(`/api/v1/products/${slug}`).expect(200);
    expect(before.body.data.packaging).toBeNull();
    expect(before.body.data.facts.DESCRIPTION.html).toContain('Mô tả kiểm thử');

    const detail = await pharmacist.http
      .get(`/api/v1/admin/reviews/${edit.body.data.revisionId}`)
      .expect(200);
    expect(detail.body.data.kind).toBe('EDIT');
    expect(detail.body.data.operations).toEqual(['update', 'fact']);
    expect(detail.body.data.diff.packaging).toEqual({ before: null, after: 'Hộp 3 vỉ x 10 viên' });
    expect(Object.keys(detail.body.data.diff)).toContain('facts');

    // người sửa (contributor) không tự duyệt được, kể cả khi không phải người gửi
    await pharmacist.http
      .put(`/api/v1/admin/products/${id}/facts/STORAGE`)
      .send({ html: '<p>Cách dùng</p>', dataSourceId: sourceId })
      .expect(202);
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${edit.body.data.revisionId}/approve`)
      .send({})
      .expect(403);
    await pharmacist2.http
      .post(`/api/v1/admin/reviews/${edit.body.data.revisionId}/approve`)
      .send({ verification: 'REFERENCE', facts: { STORAGE: 'REFERENCE' } })
      .expect(200);

    const after = await t.anon.get(`/api/v1/products/${slug}`).expect(200);
    expect(after.body.data.packaging).toBe('Hộp 3 vỉ x 10 viên');
    expect(after.body.data.facts.DESCRIPTION.html).toContain('Mô tả đã sửa');
    expect(after.body.data.facts.STORAGE.provenance.verificationStatus).toBe('REFERENCE');
    expect(after.body.data.facts.DESCRIPTION.provenance.verificationStatus).toBe('PENDING');
  });

  it('WF-05: chuyển trạng thái sai → 409 INVALID_STATE_TRANSITION; VERIFIED không nguồn → 400', async () => {
    const { id } = await draftProduct();
    // DRAFT chưa gửi duyệt → không có gì để rút lại
    const withdraw = await editor.http.post(`/api/v1/admin/products/${id}/withdraw`).expect(409);
    expect(withdraw.body.error.code).toBe('INVALID_STATE_TRANSITION');
    const { revisionId } = (
      await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(200)
    ).body.data as { revisionId: string };
    // gửi lại khi đang chờ → 409
    const twice = await editor.http.post(`/api/v1/admin/products/${id}/submit`).expect(409);
    expect(twice.body.error.code).toBe('INVALID_STATE_TRANSITION');
    // revision đã rút lại → approve 409
    await editor.http.post(`/api/v1/admin/products/${id}/withdraw`).expect(200);
    const late = await pharmacist.http
      .post(`/api/v1/admin/reviews/${revisionId}/approve`)
      .send({})
      .expect(409);
    expect(late.body.error.code).toBe('INVALID_STATE_TRANSITION');

    // gửi duyệt thiếu điều kiện → 400 (chưa có danh mục); xóa fact khi nháp → 204
    const bare = await editor.http
      .post('/api/v1/admin/products')
      .send({ name: `Thiếu danh mục ${uniq()}`, productType: 'DRUG' })
      .expect(201);
    const missing = await editor.http
      .post(`/api/v1/admin/products/${bare.body.data.id}/submit`)
      .expect(400);
    expect(missing.body.error.details[0].field).toBe('categoryIds');
    await editor.http.delete(`/api/v1/admin/products/${id}/facts/DESCRIPTION`).expect(204);

    // VERIFIED cho nội dung không có nguồn → 400
    const ing = await editor.http
      .post('/api/v1/admin/ingredients')
      .send({ name: `Hoạt chất WF ${uniq()}` })
      .expect(201);
    const sub = await editor.http
      .post(`/api/v1/admin/ingredients/${ing.body.data.id}/submit`)
      .expect(200);
    const noSource = await pharmacist.http
      .post(`/api/v1/admin/reviews/${sub.body.data.revisionId}/approve`)
      .send({ verification: 'VERIFIED' })
      .expect(400);
    expect(noSource.body.error.details[0].field).toBe('verification');
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${sub.body.data.revisionId}/approve`)
      .send({ verification: 'REFERENCE' })
      .expect(200);
  });

  it('bài viết, bệnh lý: cùng quy trình (EDITOR không tự xuất bản)', async () => {
    const cats = await t.http.get('/api/v1/admin/article-categories').expect(200);
    const art = await editor.http
      .post('/api/v1/admin/articles')
      .send({
        title: `Bài viết WF ${uniq()}`,
        categoryId: cats.body.data[0].id,
        excerpt: 'Tóm tắt',
        contentHtml: '<h2>Mục 1</h2><p>Nội dung</p>',
      })
      .expect(201);
    await editor.http.post(`/api/v1/admin/articles/${art.body.data.id}/republish`).expect(403);
    const sub = await editor.http
      .post(`/api/v1/admin/articles/${art.body.data.id}/submit`)
      .expect(200);
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${sub.body.data.revisionId}/approve`)
      .send({ verification: 'VERIFIED' })
      .expect(200);
    await t.anon.get(`/api/v1/articles/${art.body.data.slug}`).expect(200);

    const dis = await editor.http
      .post('/api/v1/admin/diseases')
      .send({ name: `Bệnh lý WF ${uniq()}` })
      .expect(201);
    const subD = await editor.http
      .post(`/api/v1/admin/diseases/${dis.body.data.id}/submit`)
      .expect(200);
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${subD.body.data.revisionId}/approve`)
      .send({})
      .expect(200);
    await t.anon.get(`/api/v1/diseases/${dis.body.data.slug}`).expect(200);
    // sửa bản đã xuất bản → 202
    await editor.http
      .patch(`/api/v1/admin/diseases/${dis.body.data.id}`)
      .send({ summary: 'Tóm tắt mới' })
      .expect(202);
  });

  it('AL-01: hành động RBAC_DESIGN §6 đều có audit log, không chứa mật khẩu / token', async () => {
    // Thực hiện đủ nhóm hành động ngay trong test (không phụ thuộc file test khác).
    const target = await t.createUser(['USER'], 'al01');
    const login = await t.anon
      .post('/api/v1/auth/login')
      .send({ email: target.email, password: target.password })
      .expect(200);
    const cookie = ([] as string[])
      .concat(login.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('yd_rt='))!
      .split(';')[0]!;
    const refreshed = await t.anon
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    await t.anon
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .set('X-Requested-With', 'fetch')
      .expect(401); // TOKEN_REUSE
    await t.anon
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie)
      .set('X-Requested-With', 'fetch')
      .expect(204);
    await t
      .as(refreshed.body.data.accessToken)
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: target.password, newPassword: 'Mat-Khau-AL01-2026' })
      .expect(200);
    await t.anon.post('/api/v1/auth/forgot-password').send({ email: target.email }).expect(202);
    const outbox = t.app.get<MailService, ConsoleMailService>(MailService).outbox;
    const resetToken = /token=([A-Za-z0-9_-]{43})/.exec(
      outbox.filter((m) => m.to === target.email).at(-1)!.text,
    )![1]!;
    await t.anon
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'Mat-Khau-AL01-2027' })
      .expect(204);
    // nội dung: tạo / sửa / xóa / khôi phục / ẩn
    const ing = await t.http
      .post('/api/v1/admin/ingredients')
      .send({ name: `Hoạt chất AL ${uniq()}` })
      .expect(201);
    await t.http
      .patch(`/api/v1/admin/ingredients/${ing.body.data.id}`)
      .send({ nameEn: 'AL' })
      .expect(200);
    await t.http.delete(`/api/v1/admin/ingredients/${ing.body.data.id}`).expect(204);
    await t.http.post(`/api/v1/admin/ingredients/${ing.body.data.id}/restore`).expect(200);
    const sub = await editor.http
      .post(`/api/v1/admin/ingredients/${ing.body.data.id}/submit`)
      .expect(200);
    await pharmacist.http
      .post(`/api/v1/admin/reviews/${sub.body.data.revisionId}/approve`)
      .send({})
      .expect(200);
    await t.http.post(`/api/v1/admin/ingredients/${ing.body.data.id}/unpublish`).expect(200);
    // vai trò
    const role = await t.http
      .post('/api/v1/admin/roles')
      .send({ code: `AL_${uniq().toUpperCase()}`, name: 'AL-01', level: 5 })
      .expect(201);
    await t.http
      .put(`/api/v1/admin/roles/${role.body.data.id}/permissions`)
      .send({ permissionCodes: ['product:read'] })
      .expect(200);
    await t.http
      .post(`/api/v1/admin/users/${target.id}/lock`)
      .send({ reason: 'AL-01' })
      .expect(200);
    await t.http.post(`/api/v1/admin/users/${target.id}/unlock`).expect(200);
    await t.http
      .patch(`/api/v1/admin/users/${target.id}`)
      .send({ fullName: 'Đổi tên AL' })
      .expect(200);
    await t.http
      .put(`/api/v1/admin/users/${target.id}/roles`)
      .send({ roleCodes: ['EDITOR'] })
      .expect(200);
    await t.http
      .put(`/api/v1/admin/users/${target.id}/roles`)
      .send({ roleCodes: ['USER'] })
      .expect(200);
    await t.anon
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.200.0.1')
      .send({ email: target.email, password: 'Sai-Mat-Khau-9' })
      .expect(401);
    await t.anon.post('/api/v1/auth/forgot-password').send({ email: target.email }).expect(202);
    const created = await t.http
      .post('/api/v1/admin/users')
      .send({ email: `al01-${uniq()}@test.local`, fullName: 'Được mời' })
      .expect(201);
    await t.http.delete(`/api/v1/admin/users/${created.body.data.id}`).expect(204);

    const actions = (await t.db.selectDistinct({ action: auditLogs.action }).from(auditLogs)).map(
      (r) => r.action,
    );
    for (const action of [
      'LOGIN',
      'LOGIN_FAILED',
      'LOGOUT',
      'TOKEN_REUSE',
      'PASSWORD_CHANGE',
      'PASSWORD_RESET_REQUEST',
      'PASSWORD_RESET',
      'CREATE',
      'UPDATE',
      'DELETE',
      'RESTORE',
      'SUBMIT',
      'WITHDRAW',
      'APPROVE',
      'REJECT',
      'PUBLISH',
      'UNPUBLISH',
      'USER_CREATE',
      'USER_UPDATE',
      'USER_LOCK',
      'USER_UNLOCK',
      'USER_DELETE',
      'ROLE_ASSIGN',
      'ROLE_REVOKE',
      'ROLE_CREATE',
      'PERMISSION_CHANGE',
    ]) {
      expect(actions, `thiếu audit ${action}`).toContain(action);
    }

    // before/after có mặt ở thao tác sửa / duyệt
    const [approve] = await t.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'APPROVE'))
      .limit(1);
    expect(approve!.after).not.toBeNull();
    expect(approve!.actorId).not.toBeNull();
    const [lock] = await t.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'USER_LOCK'))
      .orderBy(sql`${auditLogs.id} desc`)
      .limit(1);
    expect(lock).toMatchObject({ before: { status: 'ACTIVE' }, after: { status: 'LOCKED' } });
    expect(lock!.ip).toBeTruthy();
    expect(lock!.requestId).toBeTruthy();

    // không có mật khẩu / token / hash trong bất kỳ bản ghi nào
    const dump = await t.db.execute<{ text: string }>(
      sql`select coalesce(string_agg(concat_ws(' ', before::text, after::text, metadata::text), ' '), '') as text from audit_logs`,
    );
    const text = dump.rows[0]!.text;
    expect(text).not.toMatch(/\$argon2/);
    expect(text).not.toMatch(
      /"(password|passwordHash|tokenHash|refreshToken|accessToken)":\s*"(?!\[REDACTED\])/,
    );
    expect(text).not.toContain('Test-User-Passw0rd!');
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./);
  });
});

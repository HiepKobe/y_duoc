import { sql } from 'drizzle-orm';
import { createTestApp, uniq, type TestApp } from './setup/app.js';

describe('Danh mục, nguồn, nhà sản xuất, hoạt chất, bệnh lý (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const auditCount = async (resourceType: string, resourceId: string) => {
    const res = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from audit_logs where resource_type = ${resourceType} and resource_id = ${resourceId}`,
    );
    return res.rows[0]?.n ?? 0;
  };

  it('GET /lookups trả dạng bào chế, đường dùng, quốc gia', async () => {
    const res = await t.http.get('/api/v1/lookups').expect(200);
    expect(res.body.data.dosageForms.length).toBeGreaterThan(0);
    expect(res.body.data.countries.find((c: { code: string }) => c.code === 'VN')?.name).toBe(
      'Việt Nam',
    );
  });

  it('API-03: lookup CRUD + 400 kind sai', async () => {
    await t.http.get('/api/v1/admin/lookups/khong-co').expect(400);
    const created = await t.http
      .post('/api/v1/admin/lookups/routes')
      .send({ name: `Đường thử ${uniq()}` })
      .expect(201);
    const id = created.body.data.id as string;
    await t.http
      .patch(`/api/v1/admin/lookups/routes/${id}`)
      .send({ status: 'INACTIVE' })
      .expect(200);
    await t.http.delete(`/api/v1/admin/lookups/routes/${id}`).expect(204);
    expect(await auditCount('administration_route', id)).toBe(3);
  });

  it('API-03: nguồn dữ liệu CRUD, URL bắt buộc http(s), đang được trích dẫn → 409', async () => {
    await t.http
      .post('/api/v1/admin/data-sources')
      .send({ name: 'Nguồn lỗi', sourceType: 'REFERENCE', url: 'javascript:alert(1)' })
      .expect(400);
    const created = await t.http
      .post('/api/v1/admin/data-sources')
      .send({ name: `Nguồn thử ${uniq()}`, sourceType: 'REFERENCE', url: 'https://example.org' })
      .expect(201);
    const id = created.body.data.id as string;
    await t.http.get(`/api/v1/admin/data-sources/${id}`).expect(200);
    await t.http.delete(`/api/v1/admin/data-sources/${id}`).expect(204);
    await t.http.get(`/api/v1/admin/data-sources/${id}`).expect(404);

    const sample = await t.http.get('/api/v1/admin/data-sources?isSample=true').expect(200);
    const sampleId = sample.body.data[0].id as string;
    const res = await t.http.delete(`/api/v1/admin/data-sources/${sampleId}`).expect(409);
    expect(res.body.error.code).toBe('REFERENCE_CONFLICT');
  });

  it('nhà sản xuất: tạo, đổi slug → redirect, public chi tiết', async () => {
    const name = `Công ty thử nghiệm ${uniq()}`;
    const created = await t.http.post('/api/v1/admin/manufacturers').send({ name }).expect(201);
    const { id, slug } = created.body.data as { id: string; slug: string };
    await t.http.get(`/api/v1/manufacturers/${slug}`).expect(200);
    await t.http
      .patch(`/api/v1/admin/manufacturers/${id}`)
      .send({ slug: `${slug}-moi` })
      .expect(200);
    const redirect = await t.http.get(`/api/v1/manufacturers/${slug}`).expect(200);
    expect(redirect.headers['x-redirect']).toBe('301');
    expect(redirect.body.data.redirectTo).toBe(`/nha-san-xuat/${slug}-moi`);
    // dữ liệu mẫu phải có [MẪU] (BE kiểm tra cả khi PATCH)
    await t.http.patch(`/api/v1/admin/manufacturers/${id}`).send({ isSample: true }).expect(400);
  });

  it('danh mục: cây, tối đa 3 cấp, chặn vòng lặp, xóa còn con/sản phẩm → 409', async () => {
    const root = await t.http
      .post('/api/v1/admin/categories')
      .send({ name: `Gốc ${uniq()}` })
      .expect(201);
    const lvl2 = await t.http
      .post('/api/v1/admin/categories')
      .send({ name: `Cấp 2 ${uniq()}`, parentId: root.body.data.id })
      .expect(201);
    const lvl3 = await t.http
      .post('/api/v1/admin/categories')
      .send({ name: `Cấp 3 ${uniq()}`, parentId: lvl2.body.data.id })
      .expect(201);
    expect(lvl3.body.data.depth).toBe(3);
    await t.http
      .post('/api/v1/admin/categories')
      .send({ name: `Cấp 4 ${uniq()}`, parentId: lvl3.body.data.id })
      .expect(400);
    // chuyển cha vào con của nó → lỗi
    await t.http
      .patch(`/api/v1/admin/categories/${root.body.data.id}`)
      .send({ parentId: lvl3.body.data.id })
      .expect(400);
    // chuyển cấp 2 lên gốc → cấp 3 thành cấp 2
    await t.http
      .patch(`/api/v1/admin/categories/${lvl2.body.data.id}`)
      .send({ parentId: null })
      .expect(200);
    const moved = await t.http.get(`/api/v1/admin/categories/${lvl3.body.data.id}`).expect(200);
    expect(moved.body.data.depth).toBe(2);
    expect(moved.body.data.path.startsWith(`/${lvl2.body.data.id}/`)).toBe(true);
    // còn con → 409
    await t.http.delete(`/api/v1/admin/categories/${lvl2.body.data.id}`).expect(409);
    await t.http.delete(`/api/v1/admin/categories/${lvl3.body.data.id}`).expect(204);
    await t.http.delete(`/api/v1/admin/categories/${lvl2.body.data.id}`).expect(204);
  });

  it('API-05: xóa danh mục còn sản phẩm → 409 REFERENCE_CONFLICT', async () => {
    const tree = await t.http.get('/api/v1/admin/categories/tree').expect(200);
    const drugs = (
      tree.body.data as { slug: string; children: { id: string; productCount: number }[] }[]
    ).find((c) => c.slug === 'thuoc');
    const withProducts = drugs?.children.find((c) => c.productCount > 0);
    expect(withProducts).toBeDefined();
    const res = await t.http.delete(`/api/v1/admin/categories/${withProducts!.id}`).expect(409);
    expect(res.body.error.code).toBe('REFERENCE_CONFLICT');
  });

  it('cây public: productCount tính cả nhánh, breadcrumb', async () => {
    const tree = await t.http.get('/api/v1/categories/tree').expect(200);
    const drugs = (
      tree.body.data as {
        slug: string;
        productCount: number;
        children: { productCount: number }[];
      }[]
    ).find((c) => c.slug === 'thuoc');
    expect(drugs!.productCount).toBeGreaterThan(0);
    expect(drugs!.productCount).toBeGreaterThanOrEqual(
      Math.max(...drugs!.children.map((c) => c.productCount)),
    );
    const detail = await t.http.get('/api/v1/categories/giam-dau-ha-sot').expect(200);
    expect(detail.body.data.breadcrumb.map((b: { slug: string }) => b.slug)).toEqual([
      'thuoc',
      'giam-dau-ha-sot',
    ]);
  });

  it('API-01/03: hoạt chất – DRAFT không public; sửa PUBLISHED → 202 (revision); ẩn/hiện lại; xóa/khôi phục', async () => {
    const created = await t.http
      .post('/api/v1/admin/ingredients')
      .send({
        name: `Hoạt chất kiểm thử ${uniq()}`,
        descriptionHtml: '<p>Mô tả<script>alert(1)</script></p>',
      })
      .expect(201);
    const { id, slug } = created.body.data as { id: string; slug: string };
    expect(created.body.data.status).toBe('DRAFT');
    expect(created.body.data.descriptionHtml).not.toContain('<script');
    await t.http.get(`/api/v1/ingredients/${slug}`).expect(404);

    // Luồng duyệt được kiểm thử riêng (workflow.e2e) → đặt trực tiếp trong DB để kiểm tra luồng public.
    await t.db.execute(
      sql`update ingredients set status = 'PUBLISHED', published_at = now() where id = ${id}`,
    );
    await t.http.get(`/api/v1/ingredients/${slug}`).expect(200);
    const list = await t.http
      .get(`/api/v1/ingredients?q=${encodeURIComponent('hoat chat kiem thu')}`)
      .expect(200);
    expect(list.body.data.some((i: { id: string }) => i.id === id)).toBe(true);

    const pending = await t.http
      .patch(`/api/v1/admin/ingredients/${id}`)
      .send({ nameEn: 'x' })
      .expect(202);
    expect(pending.body.data.status).toBe('PENDING_REVIEW');
    const admin = await t.http.get(`/api/v1/admin/ingredients/${id}`).expect(200);
    expect(admin.body.data.nameEn).not.toBe('x');
    expect(admin.body.data.pendingRevision.id).toBe(pending.body.data.revisionId);
    await t.http.post(`/api/v1/admin/ingredients/${id}/withdraw`).expect(200);

    await t.http.post(`/api/v1/admin/ingredients/${id}/unpublish`).expect(200);
    await t.http.get(`/api/v1/ingredients/${slug}`).expect(404);
    await t.http.post(`/api/v1/admin/ingredients/${id}/republish`).expect(200);
    await t.http.get(`/api/v1/ingredients/${slug}`).expect(200);

    await t.http.post(`/api/v1/admin/ingredients/${id}/unpublish`).expect(200);
    const edited = await t.http
      .patch(`/api/v1/admin/ingredients/${id}`)
      .send({ nameEn: 'Test' })
      .expect(200);
    expect(edited.body.data.status).toBe('DRAFT');
    expect(edited.body.data.verificationStatus).toBe('PENDING');
    // đã sửa sau khi ẩn → không được republish bản chưa duyệt
    await t.http.post(`/api/v1/admin/ingredients/${id}/republish`).expect(409);

    await t.http.delete(`/api/v1/admin/ingredients/${id}`).expect(204);
    await t.http.get(`/api/v1/admin/ingredients/${id}`).expect(404);
    await t.http.post(`/api/v1/admin/ingredients/${id}/restore`).expect(200);
    await t.http.get(`/api/v1/admin/ingredients/${id}`).expect(200);
  });

  it('DB-03: slug trùng → 409; tạo lại slug sau khi xóa mềm thành công', async () => {
    const slug = `benh-ly-thu-${uniq()}`;
    const first = await t.http
      .post('/api/v1/admin/diseases')
      .send({ name: 'Bệnh lý thử', slug })
      .expect(201);
    await t.http.post('/api/v1/admin/diseases').send({ name: 'Bệnh lý thử 2', slug }).expect(409);
    await t.http.delete(`/api/v1/admin/diseases/${first.body.data.id}`).expect(204);
    await t.http.post('/api/v1/admin/diseases').send({ name: 'Bệnh lý thử 3', slug }).expect(201);
    // khôi phục bản cũ khi slug đã bị dùng → 409
    await t.http.post(`/api/v1/admin/diseases/${first.body.data.id}/restore`).expect(409);
  });

  it('bệnh lý public: sản phẩm liên quan kèm relationType và nguồn', async () => {
    const list = await t.http.get('/api/v1/diseases').expect(200);
    const slugs = (list.body.data as { slug: string }[]).map((d) => d.slug);
    let found = false;
    for (const slug of slugs) {
      const res = await t.http.get(`/api/v1/diseases/${slug}/products`).expect(200);
      if (res.body.data.length) {
        expect(res.body.data[0].relationType).toBe('RELATED');
        expect(res.body.data[0].relationProvenance.source.type).toBe('INTERNAL_SAMPLE');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });
});

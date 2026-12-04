import { sql } from 'drizzle-orm';
import { createTestApp, uniq, type TestApp } from './setup/app.js';

describe('Sản phẩm (e2e)', () => {
  let t: TestApp;
  let sourceId: string;
  let ingredientId: string;
  let categoryId: string;

  beforeAll(async () => {
    t = await createTestApp();
    const src = await t.http
      .post('/api/v1/admin/data-sources')
      .send({
        name: `Nguồn tham khảo ${uniq()}`,
        sourceType: 'REFERENCE',
        url: 'https://example.org/nguon',
      })
      .expect(201);
    sourceId = src.body.data.id;
    const ing = await t.http
      .post('/api/v1/admin/ingredients')
      .send({ name: `Hoạt chất SP ${uniq()}` })
      .expect(201);
    ingredientId = ing.body.data.id;
    const tree = await t.http.get('/api/v1/admin/categories/tree').expect(200);
    categoryId = (tree.body.data as { slug: string; children: { id: string }[] }[]).find(
      (c) => c.slug === 'thuoc',
    )!.children[0]!.id;
  });
  afterAll(() => t.close());

  const publish = (id: string) =>
    t.db.execute(
      sql`update products set status = 'PUBLISHED', published_at = now() where id = ${id}`,
    );

  it('validate: dữ liệu mẫu phải có [MẪU]; số đăng ký bắt buộc có nguồn; danh mục chính phải thuộc danh sách', async () => {
    await t.http
      .post('/api/v1/admin/products')
      .send({ name: 'Không tiền tố', productType: 'DRUG', isSample: true })
      .expect(400);
    const noSource = await t.http
      .post('/api/v1/admin/products')
      .send({ name: 'Có số đăng ký', productType: 'DRUG', registrationNumber: 'VD-TEST-1' })
      .expect(400);
    expect(noSource.body.error.details[0].field).toBe('registrationNumber');
    await t.http
      .post('/api/v1/admin/products')
      .send({
        name: 'Sai danh mục chính',
        productType: 'DRUG',
        categoryIds: [categoryId],
        primaryCategoryId: sourceId,
      })
      .expect(400);
    await t.http
      .post('/api/v1/admin/products')
      .send({
        name: 'Nhà sản xuất không tồn tại',
        productType: 'DRUG',
        manufacturerId: '01a24011-0000-7000-8000-000000000000',
      })
      .expect(400);
  });

  it('API-01/03/06: vòng đời sản phẩm đầy đủ', async () => {
    const name = `Sản phẩm kiểm thử ${uniq()}`;
    const created = await t.http
      .post('/api/v1/admin/products')
      .send({ name, productType: 'DRUG', categoryIds: [categoryId] })
      .expect(201);
    const { id, slug, code } = created.body.data as { id: string; slug: string; code: string };
    expect(code).toMatch(/^SP-\d{6}$/);
    expect(created.body.data.status).toBe('DRAFT');
    expect(created.body.data.prescriptionType).toBe('UNKNOWN');

    // DRAFT → public 404
    await t.http.get(`/api/v1/products/${slug}`).expect(404);

    // fact bắt buộc có nguồn; HTML được sanitize
    await t.http
      .put(`/api/v1/admin/products/${id}/facts/DESCRIPTION`)
      .send({ html: '<p>Mô tả</p>' })
      .expect(400);
    const fact = await t.http
      .put(`/api/v1/admin/products/${id}/facts/DESCRIPTION`)
      .send({
        html: '<p onclick="x()">Mô tả <img src=x onerror=alert(1)><a href="javascript:alert(1)">link</a></p>',
        dataSourceId: sourceId,
      })
      .expect(200);
    expect(fact.body.data.contentHtml).not.toMatch(/onclick|onerror|javascript:/);
    await t.http
      .put(`/api/v1/admin/products/${id}/facts/KHONG_CO`)
      .send({ html: '<p>x</p>', dataSourceId: sourceId })
      .expect(400);

    // hàm lượng bắt buộc có đơn vị và nguồn
    await t.http
      .put(`/api/v1/admin/products/${id}/ingredients`)
      .send([{ ingredientId, strengthValue: 500 }])
      .expect(400);
    await t.http
      .put(`/api/v1/admin/products/${id}/ingredients`)
      .send([
        {
          ingredientId,
          strengthValue: 500,
          strengthUnit: 'mg',
          sourceUrl: 'https://example.org/a',
          sourceAccessedAt: '2026-12-01',
        },
      ])
      .expect(200);

    // API-06: product_search được cập nhật trong cùng transaction
    const search = await t.db.execute<{ search_text: string }>(
      sql`select search_text from product_search where product_id = ${id}`,
    );
    expect(search.rows[0]?.search_text).toContain('san pham kiem thu');
    expect(search.rows[0]?.search_text).toContain('hoat chat sp');

    await t.http
      .patch(`/api/v1/admin/products/${id}`)
      .send({ name: `${name} đổi tên` })
      .expect(200);
    const renamed = await t.db.execute<{ name_norm: string }>(
      sql`select name_norm from product_search where product_id = ${id}`,
    );
    expect(renamed.rows[0]?.name_norm).toContain('doi ten');

    // xuất bản (GĐ3 sẽ qua luồng duyệt) → public thấy; fact chưa nhập = null
    await publish(id);
    const detail = await t.http.get(`/api/v1/products/${slug}`).expect(200);
    expect(detail.body.data.facts.DESCRIPTION.provenance.source.id).toBe(sourceId);
    expect(detail.body.data.facts.INDICATIONS).toBeNull();
    expect(detail.body.data.facts.DOSAGE_ADMINISTRATION).toBeNull();
    expect(detail.body.data.ingredients[0].strength).toMatchObject({ value: 500, unit: 'mg' });
    expect(detail.body.data.seo.noindex).toBe(false);

    // sửa bản đã xuất bản (kể cả dữ liệu con) → 202, gộp vào MỘT revision chờ duyệt
    const pending = await t.http
      .patch(`/api/v1/admin/products/${id}`)
      .send({ packaging: 'Hộp' })
      .expect(202);
    const pendingRef = await t.http
      .put(`/api/v1/admin/products/${id}/references`)
      .send([])
      .expect(202);
    expect(pendingRef.body.data.revisionId).toBe(pending.body.data.revisionId);
    const stillPublic = await t.http.get(`/api/v1/products/${slug}`).expect(200);
    expect(stillPublic.body.data.packaging).not.toBe('Hộp');
    await t.http.post(`/api/v1/admin/products/${id}/withdraw`).expect(200);

    // ẩn → public 404; sửa slug → redirect 301
    await t.http.post(`/api/v1/admin/products/${id}/unpublish`).expect(200);
    await t.http.get(`/api/v1/products/${slug}`).expect(404);
    const edited = await t.http
      .patch(`/api/v1/admin/products/${id}`)
      .send({ slug: `${slug}-v2` })
      .expect(200);
    expect(edited.body.data.status).toBe('DRAFT');
    await publish(id);
    const redirect = await t.http.get(`/api/v1/products/${slug}`).expect(200);
    expect(redirect.headers['x-redirect']).toBe('301');
    expect(redirect.body.data.redirectTo).toBe(`/san-pham/${slug}-v2`);

    // xóa mềm → public 404, admin list ẩn; khôi phục
    await t.http.delete(`/api/v1/admin/products/${id}`).expect(204);
    await t.http.get(`/api/v1/products/${slug}-v2`).expect(404);
    const list = await t.http
      .get(`/api/v1/admin/products?q=${encodeURIComponent(code)}`)
      .expect(200);
    expect(list.body.meta.total).toBe(0);
    const withDeleted = await t.http
      .get(`/api/v1/admin/products?q=${code}&includeDeleted=true`)
      .expect(200);
    expect(withDeleted.body.meta.total).toBe(1);
    await t.http.post(`/api/v1/admin/products/${id}/restore`).expect(200);
    await t.http.get(`/api/v1/products/${slug}-v2`).expect(200);

    // audit: CREATE, UPDATE…, DELETE, RESTORE
    const audit = await t.db.execute<{ action: string }>(
      sql`select action from audit_logs where resource_type = 'product' and resource_id = ${id} order by created_at`,
    );
    const actions = audit.rows.map((r) => r.action);
    expect(actions[0]).toBe('CREATE');
    expect(actions).toEqual(expect.arrayContaining(['UPDATE', 'UNPUBLISH', 'DELETE', 'RESTORE']));
  });

  it('API-02: phân trang public', async () => {
    const first = await t.http
      .get('/api/v1/categories/thuoc/products?pageSize=2&page=1')
      .expect(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta).toMatchObject({ page: 1, pageSize: 2 });
    expect(first.body.meta.totalPages).toBe(Math.ceil(first.body.meta.total / 2));
    await t.http.get('/api/v1/categories/thuoc/products?pageSize=51').expect(400);
    const beyond = await t.http.get('/api/v1/categories/thuoc/products?page=200').expect(200);
    expect(beyond.body.data).toEqual([]);
  });

  it('API-01: chỉ PUBLISHED; sản phẩm liên quan; trang chủ', async () => {
    const drafts = await t.db.execute<{ slug: string }>(
      sql`select slug from products where status <> 'PUBLISHED' and is_sample limit 1`,
    );
    await t.http.get(`/api/v1/products/${drafts.rows[0]!.slug}`).expect(404);
    const list = await t.http.get('/api/v1/categories/thuoc/products?pageSize=50').expect(200);
    const slugs = (list.body.data as { slug: string }[]).map((p) => p.slug);
    expect(slugs).not.toContain(drafts.rows[0]!.slug);

    const related = await t.http.get(`/api/v1/products/${slugs[0]}/related`).expect(200);
    expect(related.body.data.length).toBeLessThanOrEqual(8);
    expect((related.body.data as { slug: string }[]).map((p) => p.slug)).not.toContain(slugs[0]);

    const home = await t.http.get('/api/v1/home').expect(200);
    expect(home.body.data.mostViewedProducts.length).toBeGreaterThan(0);
    expect(home.body.data.latestArticles.length).toBeGreaterThan(0);
  });

  it('SEC-01: từ khóa có ký tự đặc biệt không gây lỗi SQL', async () => {
    for (const q of ["' OR 1=1 --", '%_\\', 'Thuốc"; DROP TABLE products;--']) {
      await t.http.get(`/api/v1/admin/products?q=${encodeURIComponent(q)}`).expect(200);
      await t.http.get(`/api/v1/ingredients?q=${encodeURIComponent(q)}`).expect(200);
    }
    await t.http.get('/api/v1/admin/products/not-a-uuid').expect(400);
  });
});

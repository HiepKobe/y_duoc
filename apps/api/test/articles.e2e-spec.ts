import { sql } from 'drizzle-orm';
import { createTestApp, uniq, type TestApp } from './setup/app.js';

describe('Bài viết & chuyên mục (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('chuyên mục public + bài viết mẫu', async () => {
    const cats = await t.http.get('/api/v1/article-categories').expect(200);
    expect(cats.body.data[0].articleCount).toBeGreaterThan(0);
    const list = await t.http
      .get(`/api/v1/articles?category=${cats.body.data[0].slug}`)
      .expect(200);
    expect(list.body.meta.total).toBe(cats.body.data[0].articleCount);
  });

  it('SEC-02: HTML bài viết được sanitize, sinh mục lục; DRAFT không public', async () => {
    const cat = await t.http
      .post('/api/v1/admin/article-categories')
      .send({ name: `Chuyên mục ${uniq()}` })
      .expect(201);
    const created = await t.http
      .post('/api/v1/admin/articles')
      .send({
        title: `Bài viết kiểm thử ${uniq()}`,
        categoryId: cat.body.data.id,
        contentHtml:
          '<h2>Phần một</h2><p>A<script>alert(1)</script></p><iframe src="https://evil"></iframe><h3>Phần một</h3>',
      })
      .expect(201);
    const a = created.body.data as {
      id: string;
      slug: string;
      contentHtml: string;
      toc: { id: string }[];
    };
    expect(a.contentHtml).not.toMatch(/script|iframe/);
    expect(a.toc.map((i) => i.id)).toEqual(['phan-mot', 'phan-mot-2']);
    await t.http.get(`/api/v1/articles/${a.slug}`).expect(404);

    await t.db.execute(
      sql`update articles set status = 'PUBLISHED', published_at = now() where id = ${a.id}`,
    );
    const detail = await t.http.get(`/api/v1/articles/${a.slug}`).expect(200);
    expect(detail.body.data.toc).toHaveLength(2);

    // chuyên mục còn bài → 409
    await t.http.delete(`/api/v1/admin/article-categories/${cat.body.data.id}`).expect(409);
    await t.http.delete(`/api/v1/admin/articles/${a.id}`).expect(204);
    await t.http.get(`/api/v1/articles/${a.slug}`).expect(404);
    await t.http.delete(`/api/v1/admin/article-categories/${cat.body.data.id}`).expect(204);
  });

  it('bài viết phải thuộc chuyên mục tồn tại', async () => {
    await t.http
      .post('/api/v1/admin/articles')
      .send({
        title: 'Bài viết lạc chuyên mục',
        categoryId: '01a24011-0000-7000-8000-000000000000',
        contentHtml: '<p>x</p>',
      })
      .expect(400);
  });
});

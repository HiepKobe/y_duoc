import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { LocalStorageService } from '../src/storage/storage.service.js';
import { createTestApp, uniq, type TestApp } from './setup/app.js';

const png = (w: number, h: number, color = '#1e88e5') =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .png()
    .toBuffer();

describe('Media, người dùng, yêu thích (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('MED-01: upload PNG → WebP + thumb/md/lg, tên file là UUID, phục vụ tĩnh', async () => {
    const res = await t.http
      .post('/api/v1/admin/media')
      .attach('files', await png(1600, 1000, '#43a047'), {
        filename: '../../etc/passwd.png',
        contentType: 'image/png',
      })
      .expect(201);
    const m = res.body.data[0];
    expect(m.url).toMatch(/^\/api\/v1\/media\/images\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.webp$/);
    expect(Object.keys(m.variants).sort()).toEqual(['lg', 'md', 'thumb']);
    expect(m.width).toBe(1600);
    const root = t.app.get(LocalStorageService).root;
    expect(existsSync(join(root, m.url.replace('/api/v1/media/', '')))).toBe(true);
    const file = await t.http.get(m.variants.thumb).expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
  });

  it('MED-02: giả mạo đuôi, SVG → 415; quá dung lượng → 413; không có file → 400', async () => {
    await t.http
      .post('/api/v1/admin/media')
      .attach('files', Buffer.from('<?php echo 1; ?>'), {
        filename: 'shell.jpg',
        contentType: 'image/jpeg',
      })
      .expect(415);
    await t.http
      .post('/api/v1/admin/media')
      .attach(
        'files',
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        {
          filename: 'a.png',
          contentType: 'image/png',
        },
      )
      .expect(415);
    const big = Buffer.concat([await png(10, 10), Buffer.alloc(6 * 1024 * 1024)]);
    await t.http
      .post('/api/v1/admin/media')
      .attach('files', big, { filename: 'big.png', contentType: 'image/png' })
      .expect(413);
    await t.http.post('/api/v1/admin/media').expect(400);
  });

  it('xóa ảnh đang được sản phẩm dùng → 409', async () => {
    const up = await t.http
      .post('/api/v1/admin/media')
      .attach(
        'files',
        await png(
          300,
          300,
          `#${Math.floor(Math.random() * 0xffffff)
            .toString(16)
            .padStart(6, '0')}`,
        ),
        'a.png',
      )
      .expect(201);
    const mediaId = up.body.data[0].id as string;
    const product = await t.http
      .post('/api/v1/admin/products')
      .send({ name: `SP ảnh ${uniq()}`, productType: 'MEDICAL_DEVICE' })
      .expect(201);
    await t.http
      .put(`/api/v1/admin/products/${product.body.data.id}/images`)
      .send([{ mediaId, alt: 'Ảnh' }])
      .expect(200);
    await t.http.delete(`/api/v1/admin/media/${mediaId}`).expect(409);
    await t.http.put(`/api/v1/admin/products/${product.body.data.id}/images`).send([]).expect(200);
    await t.http.delete(`/api/v1/admin/media/${mediaId}`).expect(204);
  });

  it('người dùng: tạo, không trả password_hash, email trùng 409, mật khẩu yếu 400', async () => {
    const email = `nguoi-dung-${uniq()}@test.local`;
    await t.http
      .post('/api/v1/admin/users')
      .send({ email, fullName: 'Người dùng', password: '12345678' })
      .expect(400);
    const created = await t.http
      .post('/api/v1/admin/users')
      .send({
        email: email.toUpperCase(),
        fullName: 'Người dùng thử',
        password: 'Mat-Khau-Manh-123',
      })
      .expect(201);
    expect(created.body.data.email).toBe(email);
    expect(JSON.stringify(created.body)).not.toMatch(/passwordHash|password_hash|argon2/);
    await t.http
      .post('/api/v1/admin/users')
      .send({ email, fullName: 'Trùng', password: 'Mat-Khau-Manh-123' })
      .expect(409);
    const got = await t.http.get(`/api/v1/admin/users/${created.body.data.id}`).expect(200);
    expect(got.body.data.roles.map((r: { code: string }) => r.code)).toEqual(['USER']);
    const list = await t.http.get('/api/v1/admin/users?role=SUPER_ADMIN').expect(200);
    expect(list.body.meta.total).toBeGreaterThanOrEqual(1);
    // không tự xóa chính mình
    const me = await t.http.get('/api/v1/auth/me').expect(200);
    const self = await t.http.delete(`/api/v1/admin/users/${me.body.data.user.id}`).expect(403);
    expect(self.body.error.code).toBe('PRIVILEGE_ESCALATION');
    await t.http.delete(`/api/v1/admin/users/${created.body.data.id}`).expect(204);
  });

  it('yêu thích: cần đăng nhập; userId lấy từ token', async () => {
    const res = await t.anon.get('/api/v1/me/favorites').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    const user = await t.createUser(['USER'], 'fav');
    const [product] = (await t.http.get('/api/v1/home').expect(200)).body.data
      .recentlyUpdatedProducts as { id: string }[];
    await user.http.put(`/api/v1/me/favorites/${product!.id}`).expect(204);
    const ids = await user.http.get('/api/v1/me/favorites/ids').expect(200);
    expect(ids.body.data).toEqual([product!.id]);
    // user khác không thấy
    const other = await t.createUser(['USER'], 'fav2');
    expect((await other.http.get('/api/v1/me/favorites/ids').expect(200)).body.data).toEqual([]);
  });
});

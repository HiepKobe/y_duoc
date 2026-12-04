import { eq, sql } from 'drizzle-orm';
import type { Response } from 'supertest';
import { ConsoleMailService, MailService } from '../src/auth/mail/mail.service.js';
import { refreshTokens, users } from '../src/database/schema/index.js';
import { createTestApp, TEST_USER_PASSWORD, uniq, type TestApp } from './setup/app.js';

/** Lấy giá trị cookie refresh `yd_rt` từ Set-Cookie. */
function refreshCookie(res: Response): string {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const line = raw.find((c) => c.startsWith('yd_rt='));
  if (!line) throw new Error('Không có cookie yd_rt');
  return line.split(';')[0]!;
}

describe('Xác thực (e2e)', () => {
  let t: TestApp;
  let mail: ConsoleMailService;
  /** Mỗi test brute-force dùng IP riêng (trust proxy = loopback → X-Forwarded-For được dùng). */
  const ip = () =>
    `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  beforeAll(async () => {
    t = await createTestApp();
    mail = t.app.get<MailService, ConsoleMailService>(MailService);
  });
  afterAll(() => t.close());

  const refresh = (cookie: string) =>
    t.anon.post('/api/v1/auth/refresh').set('Cookie', cookie).set('X-Requested-With', 'fetch');

  it('AU-01: đăng ký → chỉ role USER, bỏ qua field roles; email trùng 409', async () => {
    const email = `dang-ky-${uniq()}@test.local`;
    const res = await t.anon
      .post('/api/v1/auth/register')
      .send({ email, password: 'Mk-manh-2026!', fullName: 'Nguyễn Văn An', roles: ['ADMIN'] })
      .expect(201);
    expect(res.body.data).toEqual({ id: expect.any(String), email, fullName: 'Nguyễn Văn An' });
    const token = await t.login(email, 'Mk-manh-2026!');
    const me = await t.as(token).get('/api/v1/auth/me').expect(200);
    expect(me.body.data.roles).toEqual(['USER']);
    expect(me.body.data.permissions).toEqual(['favorite:manage_own', 'profile:update_own']);
    await t.as(token).get('/api/v1/admin/products').expect(403);
    await t.anon
      .post('/api/v1/auth/register')
      .send({ email, password: 'Mk-manh-2026!', fullName: 'Trùng' })
      .expect(409);
  });

  it('AU-02: mật khẩu yếu / chứa email → 400 kèm chi tiết chính sách', async () => {
    const weak = await t.anon
      .post('/api/v1/auth/register')
      .send({ email: `yeu-${uniq()}@test.local`, password: 'abcdefghij', fullName: 'Yếu' })
      .expect(400);
    expect(weak.body.error.details[0]).toMatchObject({ field: 'password' });
    expect(weak.body.error.details[0].message).toMatch(/3 trong 4 nhóm/);
    const containsEmail = await t.anon
      .post('/api/v1/auth/register')
      .send({ email: 'nguyenvanan@test.local', password: 'Nguyenvanan-2026', fullName: 'An' })
      .expect(400);
    expect(containsEmail.body.error.details[0].message).toMatch(/không được chứa email/);
  });

  it('AU-03: đăng nhập → access token + cookie HttpOnly, Secure, SameSite, Path', async () => {
    const user = await t.createUser(['USER'], 'au03');
    const res = await t.anon
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    expect(res.body.data).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const rt = cookies.find((c) => c.startsWith('yd_rt='))!;
    expect(rt).toMatch(/HttpOnly/);
    expect(rt).toMatch(/Secure/);
    expect(rt).toMatch(/SameSite=Lax/);
    expect(rt).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookies.some((c) => c.startsWith('yd_session=1') && /Path=\/;/.test(c))).toBe(true);
    // DB chỉ lưu hash
    const [stored] = await t.db
      .select({ hash: refreshTokens.tokenHash })
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, user.id));
    expect(stored!.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rt).not.toContain(stored!.hash);
  });

  it('AU-04: sai mật khẩu và email không tồn tại → cùng thông báo, thời gian tương đương', async () => {
    const user = await t.createUser(['USER'], 'au04');
    const time = async (email: string) => {
      const start = performance.now();
      const res = await t.anon
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ip())
        .send({ email, password: 'Sai-Mat-Khau-123' })
        .expect(401);
      return { ms: performance.now() - start, body: res.body };
    };
    const wrong = await time(user.email);
    const missing = await time(`khong-ton-tai-${uniq()}@test.local`);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(missing.body.error).toMatchObject({
      code: wrong.body.error.code,
      message: wrong.body.error.message,
    });
    // Cả hai đều chạy argon2 → chênh lệch nhỏ (ngưỡng rộng để không chập chờn trên CI).
    expect(Math.abs(wrong.ms - missing.ms)).toBeLessThan(
      Math.max(wrong.ms, missing.ms) * 0.75 + 50,
    );
  });

  it('AU-05: sai 5 lần theo email → 429 TOO_MANY_LOGIN_ATTEMPTS (kể cả mật khẩu đúng)', async () => {
    const user = await t.createUser(['USER'], 'au05');
    for (let i = 0; i < 5; i++) {
      await t.anon
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ip())
        .send({ email: user.email, password: `Sai-${i}-Mat-Khau` })
        .expect(401);
    }
    const blocked = await t.anon
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: user.email, password: user.password })
      .expect(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_LOGIN_ATTEMPTS');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('AU-05: sai 20 lần theo IP → 429 cho mọi email từ IP đó', async () => {
    const address = ip();
    for (let i = 0; i < 20; i++) {
      await t.anon
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', address)
        .send({ email: `ip-${i}-${uniq()}@test.local`, password: 'Sai-Mat-Khau-1' })
        .expect(401);
    }
    const user = await t.createUser(['USER'], 'au05ip');
    await t.anon
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', address)
      .send({ email: user.email, password: user.password })
      .expect(429);
  });

  it('AU-06: refresh rotate; dùng lại token cũ → 401 và cả family bị thu hồi', async () => {
    const user = await t.createUser(['USER'], 'au06');
    const login = await t.anon
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const first = refreshCookie(login);
    // thiếu header chống CSRF → 403
    await t.anon.post('/api/v1/auth/refresh').set('Cookie', first).expect(403);

    const r1 = await refresh(first).expect(200);
    const second = refreshCookie(r1);
    expect(second).not.toBe(first);
    await t.as(r1.body.data.accessToken).get('/api/v1/auth/me').expect(200);

    // kẻ gian dùng lại token cũ → 401, và token mới của chủ tài khoản cũng bị thu hồi
    const reuse = await refresh(first).expect(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_INVALID');
    await refresh(second).expect(401);
    const [audit] = await t.db
      .execute<{ n: number }>(
        sql`select count(*)::int as n from audit_logs where action = 'TOKEN_REUSE' and resource_id = ${user.id}`,
      )
      .then((r) => r.rows);
    expect(audit!.n).toBe(1);
  });

  it('AU-07: logout → refresh token không dùng được; logout-all vô hiệu access token', async () => {
    const user = await t.createUser(['USER'], 'au07');
    const login = await t.anon
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const cookie = refreshCookie(login);
    await t.anon
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie)
      .set('X-Requested-With', 'fetch')
      .expect(204);
    await refresh(cookie).expect(401);

    // logout-all: access token đang dùng cũng bị từ chối ngay
    await user.http.post('/api/v1/auth/logout-all').expect(204);
    await user.http.get('/api/v1/auth/me').expect(401);
  });

  it('AU-08: khóa tài khoản → đăng nhập 403, access token cũ bị từ chối; mở khóa đăng nhập lại được', async () => {
    const user = await t.createUser(['EDITOR'], 'au08');
    await user.http.get('/api/v1/admin/products').expect(200);
    await t.http
      .post(`/api/v1/admin/users/${user.id}/lock`)
      .send({ reason: 'Kiểm thử' })
      .expect(200);
    await user.http.get('/api/v1/admin/products').expect(401);
    const locked = await t.anon
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(403);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
    await t.http.post(`/api/v1/admin/users/${user.id}/unlock`).expect(200);
    await t.login(user.email, user.password);
  });

  it('AU-09: quên mật khẩu luôn 202; token một lần, hết hạn; đặt lại thu hồi mọi phiên', async () => {
    const user = await t.createUser(['USER'], 'au09');
    const unknown = await t.anon
      .post('/api/v1/auth/forgot-password')
      .send({ email: `khong-co-${uniq()}@test.local` })
      .expect(202);
    const known = await t.anon
      .post('/api/v1/auth/forgot-password')
      .send({ email: user.email })
      .expect(202);
    expect(known.body).toEqual(unknown.body);

    const message = mail.outbox.filter((m) => m.to === user.email).at(-1)!;
    expect(message.text).toContain('http://web.test/dat-lai-mat-khau?token=');
    const token = /token=([A-Za-z0-9_-]{43})/.exec(message.text)![1]!;

    const newPassword = 'Mat-Khau-Moi-2026';
    await t.anon.post('/api/v1/auth/reset-password').send({ token, newPassword }).expect(204);
    // phiên cũ bị thu hồi
    await user.http.get('/api/v1/auth/me').expect(401);
    // token chỉ dùng một lần
    await t.anon
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'Mat-Khau-Khac-2026' })
      .expect(400);
    await t.login(user.email, newPassword);

    // token hết hạn → 400
    await t.anon.post('/api/v1/auth/forgot-password').send({ email: user.email }).expect(202);
    const expiredToken = /token=([A-Za-z0-9_-]{43})/.exec(
      mail.outbox.filter((m) => m.to === user.email).at(-1)!.text,
    )![1]!;
    await t.db.execute(
      sql`update password_reset_tokens set expires_at = now() - interval '1 minute' where user_id = ${user.id} and used_at is null`,
    );
    await t.anon
      .post('/api/v1/auth/reset-password')
      .send({ token: expiredToken, newPassword: 'Mat-Khau-Khac-2026' })
      .expect(400);
  });

  it('AU-10: access token sai chữ ký / rác / thiếu Bearer → 401; đổi mật khẩu vô hiệu token cũ', async () => {
    const user = await t.createUser(['USER'], 'au10');
    const [header, payload] = user.token.split('.');
    await t.as(`${header}.${payload}.chu-ky-gia`).get('/api/v1/auth/me').expect(401);
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload}.`;
    await t.as(none).get('/api/v1/auth/me').expect(401);
    await t.anon.get('/api/v1/auth/me').set('Authorization', 'Basic abc').expect(401);
    await t.anon.get('/api/v1/auth/me').expect(401);

    // đổi mật khẩu: sai mật khẩu hiện tại → 400; đúng → token mới, token cũ 401
    await user.http
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: 'Sai-Mat-Khau-1', newPassword: 'Mat-Khau-Moi-2027' })
      .expect(400);
    const changed = await user.http
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: TEST_USER_PASSWORD, newPassword: 'Mat-Khau-Moi-2027' })
      .expect(200);
    await user.http.get('/api/v1/auth/me').expect(401);
    await t.as(changed.body.data.accessToken).get('/api/v1/auth/me').expect(200);
  });

  it('hồ sơ cá nhân: xem / sửa, không đổi được email hay role', async () => {
    const user = await t.createUser(['USER'], 'profile');
    const res = await user.http
      .patch('/api/v1/me/profile')
      .send({ fullName: 'Tên Mới', email: 'hacker@test.local', roleCodes: ['ADMIN'] })
      .expect(200);
    expect(res.body.data).toMatchObject({ fullName: 'Tên Mới', email: user.email });
    expect(res.body.data.roles.map((r: { code: string }) => r.code)).toEqual(['USER']);
    const [row] = await t.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, user.id));
    expect(row!.email).toBe(user.email);
  });
});

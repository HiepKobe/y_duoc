import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(40),
};

describe('validateEnv', () => {
  it('dùng giá trị mặc định khi thiếu biến không bắt buộc', () => {
    const env = validateEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 4000,
      CORS_ORIGINS: ['http://localhost:3000'],
      JWT_ACCESS_TTL_SECONDS: 900,
      AUTH_COOKIE_SECURE: true,
      ALLOW_SELF_REVIEW: false,
      HIDE_SAMPLE_DATA: false,
    });
  });

  it('tách CORS_ORIGINS theo dấu phẩy', () => {
    const env = validateEnv({ ...base, CORS_ORIGINS: 'http://a.test, http://b.test,' });
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('báo lỗi khi thiếu DATABASE_URL / sai port / sai NODE_ENV', () => {
    expect(() => validateEnv({ REDIS_URL: base.REDIS_URL })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...base, API_PORT: 'abc' })).toThrow(/API_PORT/);
    expect(() => validateEnv({ ...base, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('JWT secret bắt buộc và đủ dài', () => {
    const { JWT_ACCESS_SECRET: _omit, ...noSecret } = base;
    expect(() => validateEnv(noSecret)).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('production: không cho tự duyệt, cookie bắt buộc Secure', () => {
    const prod = { ...base, NODE_ENV: 'production' };
    expect(() => validateEnv({ ...prod, ALLOW_SELF_REVIEW: 'true' })).toThrow(/ALLOW_SELF_REVIEW/);
    expect(() => validateEnv({ ...prod, AUTH_COOKIE_SECURE: 'false' })).toThrow(
      /AUTH_COOKIE_SECURE/,
    );
    expect(() => validateEnv({ ...base, ALLOW_SELF_REVIEW: 'true' })).not.toThrow();
  });
});

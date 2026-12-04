import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

describe('validateEnv', () => {
  it('dùng giá trị mặc định khi thiếu biến không bắt buộc', () => {
    const env = validateEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 4000,
      CORS_ORIGINS: ['http://localhost:3000'],
      RBAC_ENFORCEMENT: 'on',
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

  it('không cho tắt RBAC ở production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', RBAC_ENFORCEMENT: 'off' })).toThrow(
      /RBAC_ENFORCEMENT/,
    );
  });
});

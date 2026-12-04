import { validateEnv } from './env.js';

describe('validateEnv', () => {
  it('dùng giá trị mặc định khi thiếu biến', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      API_PORT: 4000,
      CORS_ORIGINS: ['http://localhost:3000'],
    });
  });

  it('tách CORS_ORIGINS theo dấu phẩy', () => {
    const env = validateEnv({ CORS_ORIGINS: 'http://a.test, http://b.test,' });
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('báo lỗi khi port hoặc NODE_ENV sai', () => {
    expect(() => validateEnv({ API_PORT: 'abc' })).toThrow(/API_PORT/);
    expect(() => validateEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});

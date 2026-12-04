import { isHealthResponse } from '@yduoc/shared';
import { createTestApp, type TestApp } from './setup/app.js';

describe('Health & hạ tầng (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('GET /health → 200', async () => {
    const res = await t.http.get('/api/v1/health').expect(200);
    expect(isHealthResponse(res.body)).toBe(true);
  });

  it('GET /health/ready → DB và Redis up', async () => {
    const res = await t.http.get('/api/v1/health/ready').expect(200);
    expect(res.body.checks.database.status).toBe('up');
    expect(res.body.checks.redis.status).toBe('up');
  });

  it('API-04: 404 có format lỗi chuẩn + requestId, trả X-Request-Id', async () => {
    const res = await t.http.get('/api/v1/khong-ton-tai').expect(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('nhận X-Request-Id hợp lệ từ client', async () => {
    const res = await t.http.get('/api/v1/health').set('X-Request-Id', 'abc-123').expect(200);
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('API-04: 400 validation có details theo field (tiếng Việt)', async () => {
    const res = await t.http.get('/api/v1/ingredients?pageSize=999').expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0]).toMatchObject({ field: 'pageSize' });
  });

  it('header bảo mật cơ bản', async () => {
    const res = await t.http.get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('Swagger JSON liệt kê endpoint nghiệp vụ', async () => {
    const res = await t.http.get('/api/docs-json').expect(200);
    const paths = Object.keys(res.body.paths as Record<string, unknown>);
    for (const p of [
      '/api/v1/products/{slug}',
      '/api/v1/admin/products',
      '/api/v1/admin/media',
      '/api/v1/categories/tree',
    ]) {
      expect(paths).toContain(p);
    }
  });
});

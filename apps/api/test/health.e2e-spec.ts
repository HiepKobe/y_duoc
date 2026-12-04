import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { isHealthResponse } from '@yduoc/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health trả về 200', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(isHealthResponse(res.body)).toBe(true);
  });

  it('route không tồn tại trả về 404', async () => {
    await request(app.getHttpServer()).get('/api/v1/khong-ton-tai').expect(404);
  });
});

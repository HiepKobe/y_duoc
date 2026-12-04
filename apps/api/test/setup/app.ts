import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DRIZZLE, type Db } from '../../src/database/database.module.js';
import { setupApp } from '../../src/setup-app.js';

export interface TestApp {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  db: Db;
  close: () => Promise<void>;
}

/** App đầy đủ như production (cùng setupApp) trên DB container. */
export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  setupApp(app);
  await app.init();
  return {
    app,
    http: request(app.getHttpServer()),
    db: app.get<Db>(DRIZZLE),
    close: () => app.close(),
  };
}

/** Hậu tố ngẫu nhiên để test không đụng dữ liệu của nhau. */
export const uniq = () => Math.random().toString(36).slice(2, 8);

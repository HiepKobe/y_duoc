import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX } from '@yduoc/shared';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import type { AppEnv } from './config/env.js';
import { setupApp } from './setup-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  setupApp(app);

  const port = app.get<ConfigService<AppEnv, true>>(ConfigService).get('API_PORT', { infer: true });
  await app.listen(port);

  const logger = app.get(Logger);
  logger.log(`API: http://localhost:${port}/${API_PREFIX}`, 'Bootstrap');
  logger.log(`Swagger: http://localhost:${port}/api/docs`, 'Bootstrap');
}

await bootstrap();

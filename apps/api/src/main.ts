import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { API_PREFIX } from '@yduoc/shared';
import { AppModule } from './app.module.js';
import type { AppEnv } from './config/env.js';
import { setupApp } from './setup-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  setupApp(app);

  const port = app.get<ConfigService<AppEnv, true>>(ConfigService).get('API_PORT', { infer: true });
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`API: http://localhost:${port}/${API_PREFIX}`);
  logger.log(`Swagger: http://localhost:${port}/api/docs`);
}

await bootstrap();

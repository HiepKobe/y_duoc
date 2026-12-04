import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_PREFIX } from '@yduoc/shared';
import type { AppEnv } from './config/env.js';

/** Cấu hình dùng chung cho main.ts và e2e test, để test chạy đúng như production. */
export function setupApp(app: INestApplication): void {
  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
  });
  app.enableShutdownHooks();

  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Y Dược API')
        .setDescription('REST API nền tảng tra cứu thông tin y dược')
        .setVersion('v1')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}

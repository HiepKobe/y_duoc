import { ConfigService } from '@nestjs/config';
import type { ServerResponse } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { API_PREFIX, configureZodLocale } from '@yduoc/shared';
import { createValidationPipe } from './common/http/validation.js';
import type { AppEnv } from './config/env.js';
import { LocalStorageService } from './storage/storage.service.js';

/** Cấu hình dùng chung cho main.ts và e2e test, để test chạy đúng như production. */
export function setupApp(app: NestExpressApplication): void {
  configureZodLocale();
  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const isProd = config.get('NODE_ENV', { infer: true }) === 'production';

  app.useLogger(app.get(Logger));
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '1mb' });

  app.use(
    helmet({
      // Ảnh media được web (origin khác) nhúng.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Swagger UI (chỉ có ở non-production) cần inline script; API JSON không bị ảnh hưởng.
      contentSecurityPolicy: isProd ? undefined : false,
      hsts: isProd,
    }),
  );

  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(createValidationPipe());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-Redirect', 'Retry-After'],
  });
  app.enableShutdownHooks();

  // Media local: tên file là UUID → cache lâu dài; nosniff chống đoán kiểu nội dung.
  app.useStaticAssets(app.get(LocalStorageService).root, {
    prefix: `/${API_PREFIX}/media/`,
    index: false,
    dotfiles: 'deny',
    fallthrough: false,
    immutable: true,
    maxAge: '365d',
    setHeaders: (res: ServerResponse) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
    },
  });

  if (!isProd) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Y Dược API')
        .setDescription(
          'REST API nền tảng tra cứu thông tin y dược. Lỗi theo format `{ error: { code, message, details, requestId } }`; ' +
            'danh sách theo `{ data, meta: { page, pageSize, total, totalPages } }`.',
        )
        .setVersion('v1')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}

import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // .env ở root monorepo (dùng chung với docker compose), cho phép ghi đè bằng apps/api/.env
      envFilePath: [
        resolve(import.meta.dirname, '../.env'),
        resolve(import.meta.dirname, '../../../.env'),
      ],
      validate: validateEnv,
    }),
    HealthModule,
  ],
})
export class AppModule {}

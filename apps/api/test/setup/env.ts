import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inject } from 'vitest';

// Đặt env TRƯỚC khi import AppModule (ConfigModule đọc env lúc import; .env không ghi đè biến đã có).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = inject('databaseUrl');
process.env.REDIS_URL = inject('redisUrl');
process.env.RBAC_ENFORCEMENT = 'off';
process.env.HIDE_SAMPLE_DATA = 'false';
process.env.LOG_LEVEL = 'silent';
process.env.MEDIA_MAX_FILE_MB = '5';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'yduoc-upload-'));

import { spawnSync } from 'node:child_process';
import { Pool } from 'pg';
import { runMigrations } from '../migrate.js';
import { loadRootEnv, requireEnv } from './load-env.js';

/** Xóa sạch DB (chỉ development/test), migrate lại rồi seed. */
loadRootEnv();
const nodeEnv = process.env.NODE_ENV ?? 'development';
if (nodeEnv === 'production') {
  console.error('✖ Không được chạy db:reset ở production');
  process.exit(1);
}
const url = requireEnv('DATABASE_URL');
const pool = new Pool({ connectionString: url, max: 1 });
try {
  await pool.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  console.log('• Đã xóa schema public, drizzle');
} finally {
  await pool.end();
}
await runMigrations(url);
console.log('• Migration hoàn tất');
const seed = spawnSync(
  process.execPath,
  ['--import', 'tsx', new URL('./seed.ts', import.meta.url).pathname],
  {
    stdio: 'inherit',
  },
);
process.exit(seed.status ?? 1);

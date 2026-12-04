import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../schema/index.js';
import { runSeed } from '../seed/index.js';
import { loadRootEnv, requireEnv } from './load-env.js';

loadRootEnv();
const flag = (name: string, fallback: boolean) => {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v === 'true' || v === '1';
};

const pool = new Pool({ connectionString: requireEnv('DATABASE_URL'), max: 2 });
try {
  await runSeed(drizzle(pool, { schema }), {
    superAdmin: {
      email: requireEnv('SEED_SUPER_ADMIN_EMAIL'),
      password: requireEnv('SEED_SUPER_ADMIN_PASSWORD'),
    },
    demoPassword: flag('SEED_DEMO_USERS', false) ? requireEnv('SEED_DEMO_PASSWORD') : undefined,
    sampleData: flag('SEED_SAMPLE_DATA', true),
    log: (m) => console.log(`• ${m}`),
  });
  console.log('✔ Seed hoàn tất');
} catch (err) {
  console.error('✖ Seed thất bại:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await pool.end();
}

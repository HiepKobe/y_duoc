import { runMigrations } from '../migrate.js';
import { loadRootEnv, requireEnv } from './load-env.js';

loadRootEnv();
await runMigrations(requireEnv('DATABASE_URL'));
console.log('✔ Migration hoàn tất');

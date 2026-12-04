import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../../src/database/migrate.js';
import * as schema from '../../src/database/schema/index.js';
import { runSeed } from '../../src/database/seed/index.js';
import { TEST_SUPER_ADMIN } from './constants.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    redisUrl: string;
  }
}

/**
 * Integration test chạy trên Postgres/Redis thật (Testcontainers) – không mock DB.
 * Migrate + seed một lần cho cả bộ test (DB-01).
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  let postgres: StartedPostgreSqlContainer | undefined;
  let redis: StartedRedisContainer | undefined;
  try {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:17-alpine').withDatabase('yduoc_test').start(),
      new RedisContainer('redis:7-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    await runMigrations(databaseUrl);
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
    try {
      await runSeed(drizzle(pool, { schema }), {
        superAdmin: TEST_SUPER_ADMIN,
        sampleData: true,
      });
    } finally {
      await pool.end();
    }
    project.provide('databaseUrl', databaseUrl);
    project.provide('redisUrl', redis.getConnectionUrl());
  } catch (err) {
    await Promise.allSettled([postgres?.stop(), redis?.stop()]);
    throw err;
  }
  return async () => {
    await Promise.allSettled([postgres?.stop(), redis?.stop()]);
  };
}

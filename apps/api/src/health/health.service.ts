import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { HealthResponse, ReadinessResponse } from '@yduoc/shared';
import type { Redis } from 'ioredis';
import { InjectDb, type Db } from '../database/database.module.js';
import { InjectRedis } from '../redis/redis.module.js';

export const SERVICE_NAME = 'yduoc-api';
export const SERVICE_VERSION = process.env.npm_package_version ?? '0.1.0';

const TIMEOUT_MS = 2_000;

async function probe(fn: () => Promise<unknown>) {
  const started = performance.now();
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS).unref(),
      ),
    ]);
    return { status: 'up' as const, latencyMs: Math.round(performance.now() - started) };
  } catch (err) {
    return { status: 'down' as const, error: err instanceof Error ? err.message : 'unknown' };
  }
}

@Injectable()
export class HealthService {
  constructor(
    @InjectDb() private readonly db: Db,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  /** Liveness: tiến trình đang chạy. */
  check(): HealthResponse {
    return {
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  /** Readiness: kết nối được Postgres và Redis. */
  async ready(): Promise<ReadinessResponse> {
    const [database, redis] = await Promise.all([
      probe(() => this.db.execute(sql`select 1`)),
      probe(() => this.redis.ping()),
    ]);
    const status = database.status === 'up' && redis.status === 'up' ? 'ok' : 'error';
    return { status, checks: { database, redis } };
  }
}

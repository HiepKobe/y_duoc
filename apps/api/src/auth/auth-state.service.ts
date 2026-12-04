import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import type { AppEnv } from '../config/env.js';
import { InjectRedis } from '../redis/redis.module.js';
import { AuthRepository, type AuthStateRow } from './auth.repository.js';

const key = (userId: string) => `user:auth:${userId}`;

/**
 * Trạng thái xác thực của user (status, token_version, role, permission) cache trong Redis
 * với TTL ngắn (RBAC_DESIGN §7). Đổi role / khóa / đổi mật khẩu → `invalidate` ngay;
 * sửa ma trận role × permission trực tiếp trong DB → có hiệu lực sau TTL (RB-06).
 * Redis lỗi → đọc thẳng DB (không chặn đăng nhập).
 */
@Injectable()
export class AuthStateService {
  private readonly logger = new Logger(AuthStateService.name);
  private readonly ttl: number;

  constructor(
    private readonly repo: AuthRepository,
    @InjectRedis() private readonly redis: Redis,
    config: ConfigService<AppEnv, true>,
  ) {
    this.ttl = config.get('AUTH_CACHE_TTL_SECONDS', { infer: true });
  }

  async get(userId: string): Promise<AuthStateRow | undefined> {
    const cached = await this.redis.get(key(userId)).catch(() => null);
    if (cached) {
      try {
        return JSON.parse(cached) as AuthStateRow;
      } catch {
        // cache hỏng → đọc lại DB
      }
    }
    const state = await this.repo.loadAuthState(userId);
    if (state) {
      await this.redis
        .set(key(userId), JSON.stringify(state), 'EX', this.ttl)
        .catch((err: unknown) => this.logger.warn({ err }, 'Không ghi được cache quyền'));
    }
    return state;
  }

  async invalidate(...userIds: string[]): Promise<void> {
    if (!userIds.length) return;
    await this.redis
      .del(...userIds.map(key))
      .catch((err: unknown) => this.logger.warn({ err }, 'Không xóa được cache quyền'));
  }
}

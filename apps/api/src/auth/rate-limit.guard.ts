import {
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Redis } from 'ioredis';
import type { AppEnv } from '../config/env.js';
import { Errors } from '../common/errors/app-exception.js';
import { InjectRedis } from '../redis/redis.module.js';

export const RATE_LIMIT_KEY = 'yd:rateLimit';

export interface RateLimitOptions {
  /** Nhóm giới hạn (các endpoint cùng nhóm dùng chung bộ đếm). */
  bucket: string;
  /** Biến môi trường chứa số request tối đa / cửa sổ. */
  limitFrom: 'AUTH_RATE_LIMIT_PER_MINUTE';
  windowSeconds: number;
}

/** Giới hạn tần suất theo IP (cửa sổ cố định trên Redis). */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @InjectRedis() private readonly redis: Redis,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return true;
    const req = context.switchToHttp().getRequest<Request>();
    const window = Math.floor(Date.now() / 1000 / options.windowSeconds);
    const key = `rl:${options.bucket}:${req.ip ?? 'unknown'}:${window}`;
    const limit = this.config.get(options.limitFrom, { infer: true });
    let count: number;
    try {
      const result = await this.redis
        .multi()
        .incr(key)
        .expire(key, options.windowSeconds, 'NX')
        .exec();
      count = Number(result?.[0]?.[1] ?? 0);
    } catch (err) {
      this.logger.warn({ err }, 'Không kiểm tra được giới hạn tần suất');
      return true;
    }
    if (count > limit) {
      const retryAfter =
        options.windowSeconds - (Math.floor(Date.now() / 1000) % options.windowSeconds);
      throw Errors.rateLimited(retryAfter);
    }
    return true;
  }
}

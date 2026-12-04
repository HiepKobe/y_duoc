import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import type { AppEnv } from '../config/env.js';
import { Errors } from '../common/errors/app-exception.js';
import { InjectRedis } from '../redis/redis.module.js';
import { sha256Hex } from './crypto.js';

/**
 * Khóa tạm đăng nhập sai (AU-05): đếm số lần sai theo email và theo IP trong cửa sổ
 * LOGIN_FAIL_WINDOW_MINUTES. Vượt ngưỡng → 429 TOO_MANY_LOGIN_ATTEMPTS, kể cả khi mật khẩu đúng.
 * Email được băm trước khi làm key (không để lộ email trong Redis).
 */
@Injectable()
export class LoginThrottleService {
  private readonly logger = new Logger(LoginThrottleService.name);
  private readonly maxPerAccount: number;
  private readonly maxPerIp: number;
  private readonly windowSeconds: number;

  constructor(
    @InjectRedis() private readonly redis: Redis,
    config: ConfigService<AppEnv, true>,
  ) {
    this.maxPerAccount = config.get('LOGIN_MAX_FAILS_PER_ACCOUNT', { infer: true });
    this.maxPerIp = config.get('LOGIN_MAX_FAILS_PER_IP', { infer: true });
    this.windowSeconds = config.get('LOGIN_FAIL_WINDOW_MINUTES', { infer: true }) * 60;
  }

  private keys(email: string, ip: string | undefined) {
    return {
      account: `login:fail:acct:${sha256Hex(email)}`,
      ip: `login:fail:ip:${ip ?? 'unknown'}`,
    };
  }

  /** Ném 429 nếu email hoặc IP đang bị khóa tạm. */
  async assertAllowed(email: string, ip: string | undefined): Promise<void> {
    const k = this.keys(email, ip);
    let counts: [string | null, string | null];
    try {
      counts = (await this.redis.mget(k.account, k.ip)) as [string | null, string | null];
    } catch (err) {
      // Redis lỗi: không chặn đăng nhập (argon2 vẫn làm chậm brute-force), ghi cảnh báo.
      this.logger.warn({ err }, 'Không kiểm tra được giới hạn đăng nhập');
      return;
    }
    const blockedKey =
      Number(counts[0] ?? 0) >= this.maxPerAccount
        ? k.account
        : Number(counts[1] ?? 0) >= this.maxPerIp
          ? k.ip
          : undefined;
    if (!blockedKey) return;
    const ttl = await this.redis.ttl(blockedKey).catch(() => this.windowSeconds);
    throw Errors.tooManyLoginAttempts(ttl > 0 ? ttl : this.windowSeconds);
  }

  async recordFailure(email: string, ip: string | undefined): Promise<void> {
    const k = this.keys(email, ip);
    try {
      await this.redis
        .multi()
        .incr(k.account)
        .expire(k.account, this.windowSeconds, 'NX')
        .incr(k.ip)
        .expire(k.ip, this.windowSeconds, 'NX')
        .exec();
    } catch (err) {
      this.logger.warn({ err }, 'Không ghi được số lần đăng nhập sai');
    }
  }

  /** Đăng nhập đúng → xóa bộ đếm của tài khoản (bộ đếm IP giữ nguyên). */
  async reset(email: string, ip: string | undefined): Promise<void> {
    await this.redis.del(this.keys(email, ip).account).catch(() => undefined);
  }
}

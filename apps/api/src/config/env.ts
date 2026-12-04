import { z } from 'zod';

/**
 * Biến môi trường của API, kiểm tra khi khởi động. Sai cấu hình → dừng ngay với thông báo rõ.
 */
const booleanFlag = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((v) =>
        v
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'DATABASE_URL phải là URL postgresql://',
    }),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    REDIS_URL: z.url({ protocol: /^rediss?$/, error: 'REDIS_URL phải là URL redis://' }),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    UPLOAD_DIR: z.string().min(1).default('uploads'),
    MEDIA_MAX_FILE_MB: z.coerce.number().min(1).max(20).default(5),
    HIDE_SAMPLE_DATA: booleanFlag.default(false),
    /** URL web (dùng tạo liên kết đặt lại mật khẩu trong email). */
    WEB_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3000'),
    /** Express `trust proxy` (IP thật sau reverse proxy / Next rewrites) – dùng cho giới hạn đăng nhập, audit. */
    TRUST_PROXY: z.string().default('loopback'),

    /* ---------- Auth (GĐ3) ---------- */
    /** Bí mật ký access token HS256, ≥ 32 byte (SYSTEM_ARCHITECTURE §6). */
    JWT_ACCESS_SECRET: z
      .string()
      .min(
        32,
        'JWT_ACCESS_SECRET phải dài tối thiểu 32 ký tự (sinh bằng: openssl rand -base64 48)',
      ),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    /** Cookie refresh có cờ Secure. Tắt chỉ khi chạy http ngoài localhost (không cho phép ở production). */
    AUTH_COOKIE_SECURE: booleanFlag.default(true),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
    /** Lời mời đặt mật khẩu khi admin tạo tài khoản không kèm mật khẩu. */
    INVITE_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(72),
    /** Giới hạn đăng nhập sai (AU-05). */
    LOGIN_MAX_FAILS_PER_ACCOUNT: z.coerce.number().int().min(1).default(5),
    LOGIN_MAX_FAILS_PER_IP: z.coerce.number().int().min(1).default(20),
    LOGIN_FAIL_WINDOW_MINUTES: z.coerce.number().int().min(1).default(15),
    /** Giới hạn tần suất chung cho /auth/* theo IP (API_DOCUMENTATION §1). */
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(10),
    /** TTL cache quyền / token_version trong Redis (RB-06: thay đổi qua DB có hiệu lực sau TTL). */
    AUTH_CACHE_TTL_SECONDS: z.coerce.number().int().min(1).max(600).default(60),
    /** Four-eyes: cho phép tự duyệt nội dung mình gửi – chỉ development/test. */
    ALLOW_SELF_REVIEW: booleanFlag.default(false),
    /** Kênh gửi email. `console`: ghi ra log (dev). SMTP thật – xem ROADMAP nợ kỹ thuật. */
    MAIL_TRANSPORT: z.enum(['console']).default('console'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.ALLOW_SELF_REVIEW) {
      ctx.addIssue({
        code: 'custom',
        path: ['ALLOW_SELF_REVIEW'],
        message: 'Không được bật tự duyệt ở production',
      });
    }
    if (!env.AUTH_COOKIE_SECURE) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_COOKIE_SECURE'],
        message: 'Cookie phiên phải có cờ Secure ở production',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Cấu hình môi trường không hợp lệ:\n${lines.join('\n')}`);
  }
  return result.data;
}

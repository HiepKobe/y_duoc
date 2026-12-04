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
    /**
     * GĐ2: chưa có đăng nhập. `off` cho phép gọi endpoint có @RequirePermissions mà không cần token
     * (chỉ development/test). `on`: mọi endpoint không @Public yêu cầu xác thực (GĐ3).
     */
    RBAC_ENFORCEMENT: z.enum(['on', 'off']).default('on'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.RBAC_ENFORCEMENT === 'off') {
      ctx.addIssue({
        code: 'custom',
        path: ['RBAC_ENFORCEMENT'],
        message: 'Không được tắt RBAC ở production',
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

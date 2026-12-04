import { z } from 'zod';

/** Chính sách mật khẩu (API_DOCUMENTATION §5): 10–128 ký tự, ≥ 3/4 nhóm ký tự. */
export const passwordSchema = z
  .string()
  .min(10, 'Mật khẩu tối thiểu 10 ký tự')
  .max(128, 'Mật khẩu tối đa 128 ký tự')
  .refine(
    (v) => [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(v)).length >= 3,
    'Mật khẩu cần ít nhất 3 trong 4 nhóm: chữ thường, chữ hoa, số, ký tự đặc biệt',
  );

export const emailSchema = z
  .email('Email không hợp lệ')
  .max(254)
  .transform((v) => v.toLowerCase());

export function passwordContainsEmail(password: string, email: string): boolean {
  const local = email.split('@')[0]?.toLowerCase() ?? '';
  return local.length >= 3 && password.toLowerCase().includes(local);
}

/** Kiểm tra mật khẩu không chứa phần trước @ của email (dùng trong superRefine). */
function refinePasswordNotEmail(
  value: { email: string; password: string },
  ctx: z.RefinementCtx,
  field = 'password',
): void {
  if (passwordContainsEmail(value.password, value.email)) {
    ctx.addIssue({ code: 'custom', path: [field], message: 'Mật khẩu không được chứa email' });
  }
}

/**
 * Đăng ký công khai. Không có field `roles`: Zod bỏ qua key lạ, nên body chứa
 * `roles: ["ADMIN"]` cũng không ảnh hưởng (RBAC_DESIGN §4.1 luật 8).
 */
export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ tên tối thiểu 2 ký tự')
      .max(120, 'Họ tên tối đa 120 ký tự'),
  })
  .superRefine((v, ctx) => {
    refinePasswordNotEmail(v, ctx);
  });
export type RegisterInput = z.infer<typeof registerSchema>;

/** Đăng nhập: không áp chính sách độ mạnh (tránh lộ chính sách / tài khoản cũ). */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Nhập mật khẩu').max(128, 'Mật khẩu tối đa 128 ký tự'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại').max(128),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ['newPassword'],
    error: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Token đặt lại: 32 byte base64url (43 ký tự). */
export const resetTokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Liên kết đặt lại mật khẩu không hợp lệ');

export const resetPasswordSchema = z.object({
  token: resetTokenSchema,
  newPassword: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Response đăng nhập / refresh. */
export interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** GET /auth/me */
export interface AuthMe {
  user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
  };
  roles: string[];
  permissions: string[];
}

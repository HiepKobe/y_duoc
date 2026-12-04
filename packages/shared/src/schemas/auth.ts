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

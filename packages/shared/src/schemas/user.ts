import { z } from 'zod';
import { USER_STATUSES } from '../enums.js';
import {
  adminPaginationQuerySchema,
  listSearchQuery,
  optionalText,
  optionalUuid,
  requiredText,
} from './common.js';
import { emailSchema, passwordContainsEmail, passwordSchema } from './auth.js';

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .-]{8,20}$/, 'Số điện thoại không hợp lệ')
  .nullable()
  .optional();

export const roleCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z][A-Z0-9_]{1,49}$/, 'Mã vai trò gồm chữ in hoa, số và dấu gạch dưới (2–50 ký tự)');

const roleCodesSchema = z
  .array(roleCodeSchema)
  .min(1, 'Chọn ít nhất một vai trò')
  .max(10)
  .transform((v) => [...new Set(v)]);

/**
 * POST /admin/users. Không nhập mật khẩu → hệ thống gửi liên kết đặt mật khẩu qua email.
 * `roleCodes` mặc định USER; kiểm tra luật chống nâng quyền ở server (RBAC_DESIGN §4.1).
 */
export const createUserSchema = z
  .object({
    email: emailSchema,
    fullName: requiredText(2, 120),
    phone: phoneSchema,
    password: passwordSchema.optional(),
    roleCodes: roleCodesSchema.default(['USER']),
  })
  .superRefine((v, ctx) => {
    if (v.password && passwordContainsEmail(v.password, v.email)) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'Mật khẩu không được chứa email',
      });
    }
  });
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  fullName: requiredText(2, 120).optional(),
  phone: phoneSchema,
  avatarMediaId: optionalUuid,
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const adminUserListQuerySchema = adminPaginationQuerySchema.extend({
  q: listSearchQuery,
  status: z.enum(USER_STATUSES).optional(),
  role: z.string().trim().max(50).optional(),
  sort: z.enum(['-createdAt', 'email', 'fullName', '-lastLoginAt']).default('-createdAt'),
});
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export const auditLogQuerySchema = adminPaginationQuerySchema.extend({
  actorId: z.uuid().optional(),
  action: z.string().trim().max(50).optional(),
  resourceType: z.string().trim().max(40).optional(),
  resourceId: z.string().trim().max(100).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const lockUserSchema = z.object({ reason: optionalText(500) });

export type LockUserInput = z.infer<typeof lockUserSchema>;

export const assignRolesSchema = z.object({ roleCodes: roleCodesSchema });
export type AssignRolesInput = z.infer<typeof assignRolesSchema>;

/** PATCH /me/profile */
export const updateProfileSchema = z.object({
  fullName: requiredText(2, 120).optional(),
  phone: phoneSchema,
  avatarMediaId: optionalUuid,
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const userActivityQuerySchema = adminPaginationQuerySchema;

/* ---------------- Vai trò & quyền (role:manage) ---------------- */

const permissionCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z_]+:[a-z_]+$/, 'Mã quyền có dạng resource:action');

export const createRoleSchema = z.object({
  code: roleCodeSchema,
  name: requiredText(2, 100),
  description: optionalText(500),
  /** Role tự tạo luôn thấp hơn SUPER_ADMIN (100). */
  level: z.coerce.number().int().min(1, 'Cấp tối thiểu 1').max(99, 'Cấp tối đa 99'),
  permissionCodes: z.array(permissionCodeSchema).max(200).default([]),
});
export type CreateRoleInput = z.infer<typeof createRoleSchema>;

/** Không sửa `level`/`code` qua API (RBAC_DESIGN §4.1 luật 4). */
export const updateRoleSchema = z.object({
  name: requiredText(2, 100).optional(),
  description: optionalText(500),
});
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export const setRolePermissionsSchema = z.object({
  permissionCodes: z
    .array(permissionCodeSchema)
    .max(200)
    .transform((v) => [...new Set(v)]),
});
export type SetRolePermissionsInput = z.infer<typeof setRolePermissionsSchema>;

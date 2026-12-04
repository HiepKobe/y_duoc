import { z } from 'zod';
import { USER_STATUSES } from '../enums.js';
import {
  adminPaginationQuerySchema,
  listSearchQuery,
  optionalText,
  optionalUuid,
  requiredText,
} from './common.js';
import { emailSchema, passwordSchema } from './auth.js';

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .-]{8,20}$/, 'Số điện thoại không hợp lệ')
  .nullable()
  .optional();

export const createUserSchema = z.object({
  email: emailSchema,
  fullName: requiredText(2, 120),
  phone: phoneSchema,
  password: passwordSchema,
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

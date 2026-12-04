import { z } from 'zod';
import { CONTENT_ENTITIES, FACT_TYPES, REVISION_STATUSES } from '../enums.js';
import { adminPaginationQuerySchema, optionalText, uuidSchema } from './common.js';

/** Trạng thái xác minh người duyệt được chọn (USER_CONTRIBUTED chỉ do import/nhập liệu). */
export const REVIEW_VERIFICATION_CHOICES = ['VERIFIED', 'REFERENCE', 'PENDING'] as const;
export type ReviewVerificationChoice = (typeof REVIEW_VERIFICATION_CHOICES)[number];
const choice = z.enum(REVIEW_VERIFICATION_CHOICES);

export const reviewListQuerySchema = adminPaginationQuerySchema.extend({
  entityType: z.enum(CONTENT_ENTITIES).optional(),
  status: z.enum(REVISION_STATUSES).default('PENDING_REVIEW'),
  submittedBy: uuidSchema.optional(),
});
export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;

/**
 * POST /admin/reviews/{id}/approve (API_DOCUMENTATION §9.2).
 * `verification`: trạng thái xác minh của nội dung chính; không gửi → giữ PENDING
 * (xuất bản nhưng chưa xác minh – UI hiện badge tương ứng). VERIFIED bắt buộc có nguồn (DB CHECK).
 */
export const approveReviewSchema = z.object({
  note: optionalText(1000),
  verification: choice.optional(),
  facts: z.partialRecord(z.enum(FACT_TYPES), choice).optional(),
  ingredients: z.record(uuidSchema, choice).optional(),
  diseases: z.record(uuidSchema, choice).optional(),
});
export type ApproveReviewInput = z.infer<typeof approveReviewSchema>;

export const rejectReviewSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, 'Nhập lý do từ chối (tối thiểu 3 ký tự)')
    .max(1000, 'Tối đa 1000 ký tự'),
});
export type RejectReviewInput = z.infer<typeof rejectReviewSchema>;

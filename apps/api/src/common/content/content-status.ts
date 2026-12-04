import type { ContentStatus } from '@yduoc/shared';
import { Errors } from '../errors/app-exception.js';

/**
 * Luật sửa nội dung trước khi có quy trình duyệt (GĐ2; GĐ3 bổ sung revision):
 * - DRAFT / REJECTED: sửa trực tiếp, giữ trạng thái.
 * - ARCHIVED: sửa → quay về DRAFT (phải duyệt lại mới hiện được; không "republish" bản chưa duyệt).
 * - PUBLISHED: không sửa trực tiếp → PUBLISHED_EDIT_REQUIRES_REVIEW.
 * - PENDING_REVIEW: đang chờ duyệt → INVALID_STATE_TRANSITION.
 */
export function statusAfterEdit(current: ContentStatus): ContentStatus {
  switch (current) {
    case 'DRAFT':
    case 'REJECTED':
      return current;
    case 'ARCHIVED':
      return 'DRAFT';
    case 'PUBLISHED':
      throw Errors.publishedEditRequiresReview();
    case 'PENDING_REVIEW':
      throw Errors.invalidTransition('Nội dung đang chờ duyệt, không thể sửa');
  }
}

/** PUBLISHED → ARCHIVED (ẩn). */
export function assertCanUnpublish(current: ContentStatus): void {
  if (current !== 'PUBLISHED') throw Errors.invalidTransition('Chỉ ẩn được nội dung đang xuất bản');
}

/** ARCHIVED → PUBLISHED (hiện lại bản đã từng được duyệt, chưa bị sửa). */
export function assertCanRepublish(current: ContentStatus, publishedAt: Date | null): void {
  if (current !== 'ARCHIVED' || !publishedAt) {
    throw Errors.invalidTransition('Chỉ hiện lại được nội dung đã ẩn và chưa bị sửa sau khi duyệt');
  }
}

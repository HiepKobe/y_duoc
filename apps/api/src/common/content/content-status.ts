import type { ContentStatus } from '@yduoc/shared';
import { Errors } from '../errors/app-exception.js';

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

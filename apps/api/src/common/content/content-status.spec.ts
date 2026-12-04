import { AppException } from '../errors/app-exception.js';
import { assertCanRepublish, assertCanUnpublish, statusAfterEdit } from './content-status.js';

describe('statusAfterEdit', () => {
  it('giữ DRAFT / REJECTED, ARCHIVED về DRAFT', () => {
    expect(statusAfterEdit('DRAFT')).toBe('DRAFT');
    expect(statusAfterEdit('REJECTED')).toBe('REJECTED');
    expect(statusAfterEdit('ARCHIVED')).toBe('DRAFT');
  });

  it('chặn sửa trực tiếp bản PUBLISHED và PENDING_REVIEW', () => {
    expect(() => statusAfterEdit('PUBLISHED')).toThrow(AppException);
    try {
      statusAfterEdit('PUBLISHED');
    } catch (e) {
      expect((e as AppException).code).toBe('PUBLISHED_EDIT_REQUIRES_REVIEW');
    }
    expect(() => statusAfterEdit('PENDING_REVIEW')).toThrow(/chờ duyệt/);
  });
});

describe('unpublish / republish', () => {
  it('chỉ ẩn bản PUBLISHED', () => {
    expect(() => assertCanUnpublish('PUBLISHED')).not.toThrow();
    expect(() => assertCanUnpublish('DRAFT')).toThrow();
  });

  it('chỉ hiện lại bản ARCHIVED đã từng xuất bản', () => {
    expect(() => assertCanRepublish('ARCHIVED', new Date())).not.toThrow();
    expect(() => assertCanRepublish('ARCHIVED', null)).toThrow();
    expect(() => assertCanRepublish('DRAFT', new Date())).toThrow();
  });
});

import { assertCanRepublish, assertCanUnpublish } from './content-status.js';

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

import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-redirect';

describe('safeNextPath', () => {
  it('giữ đường dẫn nội bộ', () => {
    expect(safeNextPath('/admin/san-pham?page=2')).toBe('/admin/san-pham?page=2');
  });
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', '', null])(
    'từ chối %s',
    (v) => {
      expect(safeNextPath(v, '/tai-khoan')).toBe('/tai-khoan');
    },
  );
});

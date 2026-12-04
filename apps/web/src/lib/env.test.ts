import { describe, expect, it } from 'vitest';
import { normalizeBaseUrl } from './env';

describe('normalizeBaseUrl', () => {
  it('dùng giá trị mặc định khi rỗng', () => {
    expect(normalizeBaseUrl(undefined, 'http://x.test')).toBe('http://x.test');
    expect(normalizeBaseUrl('  ', 'http://x.test')).toBe('http://x.test');
  });

  it('bỏ dấu / ở cuối', () => {
    expect(normalizeBaseUrl('http://api.test/api/v1///', 'http://x.test')).toBe(
      'http://api.test/api/v1',
    );
  });
});

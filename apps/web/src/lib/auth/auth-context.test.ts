import { describe, expect, it } from 'vitest';
import { checkPermissions } from './auth-context';

describe('checkPermissions', () => {
  const granted = new Set(['product:read', 'product:update']);

  it('mode all: cần đủ mọi quyền', () => {
    expect(checkPermissions(granted, ['product:read', 'product:update'], 'all')).toBe(true);
    expect(checkPermissions(granted, ['product:read', 'product:verify'], 'all')).toBe(false);
  });

  it('mode any: chỉ cần một quyền', () => {
    expect(checkPermissions(granted, ['product:verify', 'product:update'], 'any')).toBe(true);
    expect(checkPermissions(granted, ['user:read', 'role:read'], 'any')).toBe(false);
  });

  it('danh sách rỗng ở mode any → không có quyền (deny by default)', () => {
    expect(checkPermissions(granted, [], 'any')).toBe(false);
  });
});

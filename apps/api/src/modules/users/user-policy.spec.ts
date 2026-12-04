import { assertCanAssignRoles, assertCanManage, assertNotSelf } from './user-policy.js';

const SUPER = { id: 's1', level: 100 };
const ADMIN = { id: 'a1', level: 80 };
const role = (code: string, level: number, isAssignable = true) => ({ code, level, isAssignable });
const code = (fn: () => void) => {
  try {
    fn();
    return 'OK';
  } catch (e) {
    return (e as { code: string }).code;
  }
};

describe('Luật chống tự nâng quyền (RBAC_DESIGN §4.1)', () => {
  it('luật 1: không tự thao tác trên chính mình', () => {
    expect(code(() => assertNotSelf(SUPER, SUPER, 'khóa'))).toBe('PRIVILEGE_ESCALATION');
    expect(code(() => assertNotSelf(SUPER, ADMIN, 'khóa'))).toBe('OK');
  });

  it('luật 2: ADMIN chỉ quản lý level < 80; SUPER_ADMIN quản lý cả SUPER_ADMIN khác', () => {
    expect(code(() => assertCanManage(ADMIN, { id: 'x', level: 60 }))).toBe('OK');
    expect(code(() => assertCanManage(ADMIN, { id: 'x', level: 80 }))).toBe('PRIVILEGE_ESCALATION');
    expect(code(() => assertCanManage(ADMIN, { id: 'x', level: 100 }))).toBe(
      'PRIVILEGE_ESCALATION',
    );
    expect(code(() => assertCanManage(SUPER, { id: 'x', level: 100 }))).toBe('OK');
  });

  it('luật 3: ADMIN không gán ADMIN/SUPER_ADMIN; SUPER_ADMIN gán được mọi role; GUEST không gán được', () => {
    expect(code(() => assertCanAssignRoles(ADMIN, [role('EDITOR', 50)]))).toBe('OK');
    expect(code(() => assertCanAssignRoles(ADMIN, [role('ADMIN', 80)]))).toBe(
      'PRIVILEGE_ESCALATION',
    );
    expect(code(() => assertCanAssignRoles(ADMIN, [role('SUPER_ADMIN', 100)]))).toBe(
      'PRIVILEGE_ESCALATION',
    );
    expect(code(() => assertCanAssignRoles(SUPER, [role('SUPER_ADMIN', 100)]))).toBe('OK');
    expect(code(() => assertCanAssignRoles(SUPER, [role('GUEST', 0, false)]))).toBe(
      'VALIDATION_ERROR',
    );
  });
});

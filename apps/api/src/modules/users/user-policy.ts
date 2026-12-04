import { SUPER_ADMIN_LEVEL } from '@yduoc/shared';
import type { AuthUser } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';

/**
 * Luật chống tự nâng quyền (RBAC_DESIGN §4.1) – hàm thuần để unit test.
 * L(u) = level lớn nhất trong các role của u.
 */
export interface PolicyActor {
  id: string;
  level: number;
}

export interface PolicyTarget {
  id: string;
  level: number;
}

export interface AssignableRole {
  code: string;
  level: number;
  isAssignable: boolean;
}

export const toPolicyActor = (user: AuthUser): PolicyActor => ({ id: user.id, level: user.level });

const isSuper = (actor: PolicyActor) => actor.level >= SUPER_ADMIN_LEVEL;

/** Luật 1: không tự khóa / xóa / đổi role của chính mình. */
export function assertNotSelf(actor: PolicyActor, target: { id: string }, action: string): void {
  if (actor.id === target.id) {
    throw Errors.privilegeEscalation(`Không thể tự ${action} tài khoản của chính mình`);
  }
}

/** Luật 2: chỉ tác động lên người có level thấp hơn; SUPER_ADMIN được tác động lên SUPER_ADMIN khác. */
export function assertCanManage(actor: PolicyActor, target: PolicyTarget): void {
  if (isSuper(actor)) return;
  if (target.level >= actor.level) {
    throw Errors.privilegeEscalation(
      'Bạn chỉ được quản lý tài khoản có vai trò thấp hơn vai trò của mình',
    );
  }
}

/**
 * Luật 3 & 6: chỉ gán / gỡ role có level thấp hơn mình (SUPER_ADMIN gán được mọi role).
 * Role không gán được cho tài khoản (GUEST) → 400.
 */
export function assertCanAssignRoles(actor: PolicyActor, roles: readonly AssignableRole[]): void {
  for (const role of roles) {
    if (!role.isAssignable) {
      throw Errors.validation([
        {
          field: 'roleCodes',
          code: 'not_assignable',
          message: `Vai trò ${role.code} không gán được cho tài khoản`,
        },
      ]);
    }
    if (!isSuper(actor) && role.level >= actor.level) {
      throw Errors.privilegeEscalation(
        `Không được gán hoặc gỡ vai trò ${role.code} (ngang hoặc cao hơn vai trò của bạn)`,
      );
    }
  }
}

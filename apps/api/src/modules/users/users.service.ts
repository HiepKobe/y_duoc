import { Injectable } from '@nestjs/common';
import type {
  AdminUserListQuery,
  AssignRolesInput,
  CreateUserInput,
  PaginationQuery,
  UpdateProfileInput,
  UpdateUserInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { AuthRepository } from '../../auth/auth.repository.js';
import { AuthStateService } from '../../auth/auth-state.service.js';
import { AuthService } from '../../auth/auth.service.js';
import { randomToken } from '../../auth/crypto.js';
import type { AuthUser } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import { hashPassword } from '../../common/utils/password.js';
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
import {
  assertCanAssignRoles,
  assertCanManage,
  assertNotSelf,
  toPolicyActor,
  type PolicyTarget,
} from './user-policy.js';
import { UsersRepository } from './users.repository.js';

const RESOURCE = 'user';
const SUPER_ADMIN = 'SUPER_ADMIN';

@Injectable()
export class UsersService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: UsersRepository,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly authRepo: AuthRepository,
    private readonly authState: AuthStateService,
  ) {}

  async list(query: AdminUserListQuery) {
    const { rows, total } = await this.repo.list(query);
    const roleMap = await this.repo.rolesOf(rows.map((r) => r.id));
    return toPage(
      rows.map((r) => ({ ...r, roles: roleMap.get(r.id) ?? [] })),
      total,
      query.page,
      query.pageSize,
    );
  }

  async get(id: string) {
    const row = await this.repo.findById(id);
    if (!row) throw Errors.notFound('Người dùng');
    const roleMap = await this.repo.rolesOf([id]);
    return { ...row, roles: roleMap.get(id) ?? [] };
  }

  /** Lịch sử hoạt động của user (audit log do user thực hiện). */
  async activity(id: string, query: PaginationQuery) {
    await this.get(id);
    return this.audit.list({ ...query, actorId: id });
  }

  /** Level lớn nhất của target (RBAC_DESIGN §4.1). */
  private async target(id: string, tx?: Tx): Promise<PolicyTarget & { roles: string[] }> {
    const roles = await this.repo.roleDetailsOf(id, tx);
    return {
      id,
      level: Math.max(0, ...roles.map((r) => r.level)),
      roles: roles.map((r) => r.code),
    };
  }

  private async resolveRoles(codes: string[], tx?: Tx) {
    const found = await this.repo.rolesByCodes(codes, tx);
    const missing = codes.filter((c) => !found.some((r) => r.code === c));
    if (missing.length) {
      throw Errors.validation([
        {
          field: 'roleCodes',
          code: 'not_found',
          message: `Vai trò không tồn tại: ${missing.join(', ')}`,
        },
      ]);
    }
    return found;
  }

  async create(actor: AuthUser, input: CreateUserInput) {
    const roles = await this.resolveRoles(input.roleCodes);
    // Luật 6: không tạo user có quyền cao hơn / ngang mình.
    assertCanAssignRoles(toPolicyActor(actor), roles);
    if (await this.repo.emailExists(input.email)) {
      throw Errors.conflict('Email đã được sử dụng', [
        { field: 'email', code: 'duplicate', message: 'Email đã tồn tại' },
      ]);
    }
    // Không nhập mật khẩu → mật khẩu ngẫu nhiên không ai biết + email mời đặt mật khẩu.
    const passwordHash = await hashPassword(input.password ?? randomToken());
    return this.db.transaction(async (tx) => {
      const user = await this.repo.insert(tx, {
        email: input.email,
        fullName: input.fullName,
        phone: input.phone ?? null,
        passwordHash,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      for (const role of roles) await this.repo.addRole(tx, user.id, role.id, actor.id);
      if (!input.password) {
        await this.auth.sendResetLink(tx, { id: user.id, email: user.email }, 'invite');
      }
      await this.audit.record(tx, {
        action: 'USER_CREATE',
        resourceType: RESOURCE,
        resourceId: user.id,
        after: { ...user, roles: input.roleCodes },
        metadata: { invited: !input.password },
      });
      return { ...user, roles: roles.map((r) => ({ code: r.code })) };
    });
  }

  async update(actor: AuthUser, id: string, input: UpdateUserInput) {
    const current = await this.get(id);
    if (actor.id !== id) assertCanManage(toPolicyActor(actor), await this.target(id));
    return this.db.transaction(async (tx) => {
      const user = await this.repo.update(tx, id, { ...input, updatedBy: actor.id });
      const { roles: _roles, ...before } = current;
      await this.audit.record(tx, {
        action: 'USER_UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(before, user),
      });
      return user;
    });
  }

  /** Khóa: tăng token_version + thu hồi mọi phiên → access token cũ bị từ chối ngay (AU-08). */
  async lock(actor: AuthUser, id: string, reason: string | null | undefined) {
    const current = await this.get(id);
    const policyActor = toPolicyActor(actor);
    assertNotSelf(policyActor, current, 'khóa');
    const target = await this.target(id);
    assertCanManage(policyActor, target);
    if (current.status === 'LOCKED') throw Errors.invalidTransition('Tài khoản đã bị khóa');
    const user = await this.db.transaction(async (tx) => {
      if (target.roles.includes(SUPER_ADMIN)) await this.assertNotLastSuperAdmin(tx, id, 'khóa');
      const row = await this.repo.update(tx, id, {
        status: 'LOCKED',
        lockedReason: reason ?? null,
        updatedBy: actor.id,
      });
      await this.repo.bumpTokenVersion(tx, id);
      await this.authRepo.revokeAllSessions(tx, id);
      await this.audit.record(tx, {
        action: 'USER_LOCK',
        resourceType: RESOURCE,
        resourceId: id,
        before: { status: current.status },
        after: { status: 'LOCKED', lockedReason: reason ?? null },
      });
      return row;
    });
    await this.authState.invalidate(id);
    return user;
  }

  async unlock(actor: AuthUser, id: string) {
    const current = await this.get(id);
    const policyActor = toPolicyActor(actor);
    assertNotSelf(policyActor, current, 'mở khóa');
    assertCanManage(policyActor, await this.target(id));
    if (current.status === 'ACTIVE') throw Errors.invalidTransition('Tài khoản đang hoạt động');
    const user = await this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, {
        status: 'ACTIVE',
        lockedReason: null,
        updatedBy: actor.id,
      });
      await this.audit.record(tx, {
        action: 'USER_UNLOCK',
        resourceType: RESOURCE,
        resourceId: id,
        before: { status: current.status, lockedReason: current.lockedReason },
        after: { status: 'ACTIVE' },
      });
      return row;
    });
    await this.authState.invalidate(id);
    return user;
  }

  /**
   * Thay toàn bộ role của user. Kiểm tra: không tự đổi role (luật 1), target thấp hơn (luật 2),
   * mọi role thêm/gỡ thấp hơn actor (luật 3), không gỡ SUPER_ADMIN cuối cùng (luật 5).
   * Bị gỡ role → tăng token_version (luật 7).
   */
  async setRoles(actor: AuthUser, id: string, input: AssignRolesInput) {
    await this.get(id);
    const policyActor = toPolicyActor(actor);
    assertNotSelf(policyActor, { id }, 'đổi vai trò');
    const wanted = await this.resolveRoles(input.roleCodes);
    const result = await this.db.transaction(async (tx) => {
      const currentRoles = await this.repo.roleDetailsOf(id, tx);
      assertCanManage(policyActor, {
        id,
        level: Math.max(0, ...currentRoles.map((r) => r.level)),
      });
      const added = wanted.filter((w) => !currentRoles.some((c) => c.id === w.id));
      const removed = currentRoles.filter((c) => !wanted.some((w) => w.id === c.id));
      assertCanAssignRoles(policyActor, [...added, ...removed]);
      if (removed.some((r) => r.code === SUPER_ADMIN)) {
        await this.assertNotLastSuperAdmin(tx, id, 'gỡ vai trò SUPER_ADMIN của');
      }
      for (const role of added) await this.repo.addRole(tx, id, role.id, actor.id);
      await this.repo.removeRoles(
        tx,
        id,
        removed.map((r) => r.id),
      );
      if (removed.length) await this.repo.bumpTokenVersion(tx, id);
      const before = currentRoles.map((r) => r.code).sort();
      const after = wanted.map((r) => r.code).sort();
      if (added.length) {
        await this.audit.record(tx, {
          action: 'ROLE_ASSIGN',
          resourceType: RESOURCE,
          resourceId: id,
          before: { roles: before },
          after: { roles: after },
          metadata: { added: added.map((r) => r.code) },
        });
      }
      if (removed.length) {
        await this.audit.record(tx, {
          action: 'ROLE_REVOKE',
          resourceType: RESOURCE,
          resourceId: id,
          before: { roles: before },
          after: { roles: after },
          metadata: { removed: removed.map((r) => r.code) },
        });
      }
      return after;
    });
    await this.authState.invalidate(id);
    return { id, roles: result };
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const current = await this.get(id);
    const policyActor = toPolicyActor(actor);
    assertNotSelf(policyActor, current, 'xóa');
    const target = await this.target(id);
    assertCanManage(policyActor, target);
    await this.db.transaction(async (tx) => {
      if (target.roles.includes(SUPER_ADMIN)) await this.assertNotLastSuperAdmin(tx, id, 'xóa');
      await this.repo.update(tx, id, {
        deletedAt: new Date(),
        status: 'LOCKED',
        updatedBy: actor.id,
      });
      await this.repo.bumpTokenVersion(tx, id);
      await this.authRepo.revokeAllSessions(tx, id);
      await this.audit.record(tx, {
        action: 'USER_DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
    await this.authState.invalidate(id);
  }

  /** Luật 5: không để hệ thống không còn SUPER_ADMIN đang hoạt động. */
  private async assertNotLastSuperAdmin(tx: Tx, targetId: string, action: string) {
    const active = await this.repo.lockActiveSuperAdmins(tx);
    if (active.includes(targetId) && active.length <= 1) {
      throw Errors.conflict(`Không thể ${action} SUPER_ADMIN đang hoạt động cuối cùng`);
    }
  }

  /* ---------------- Hồ sơ của chính mình (/me/profile) ---------------- */

  async profile(user: AuthUser) {
    const me = await this.get(user.id);
    return {
      id: me.id,
      email: me.email,
      fullName: me.fullName,
      phone: me.phone,
      avatarMediaId: me.avatarMediaId,
      emailVerifiedAt: me.emailVerifiedAt,
      lastLoginAt: me.lastLoginAt,
      createdAt: me.createdAt,
      roles: me.roles,
    };
  }

  async updateProfile(user: AuthUser, input: UpdateProfileInput) {
    const current = await this.get(user.id);
    await this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, user.id, { ...input, updatedBy: user.id });
      const { roles: _roles, ...before } = current;
      await this.audit.record(tx, {
        action: 'USER_UPDATE',
        resourceType: RESOURCE,
        resourceId: user.id,
        ...diffFields(before, row),
        metadata: { via: 'profile' },
      });
    });
    await this.authState.invalidate(user.id);
    return this.profile(user);
  }
}

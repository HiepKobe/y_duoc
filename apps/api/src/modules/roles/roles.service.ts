import { Injectable } from '@nestjs/common';
import {
  SUPER_ADMIN_LEVEL,
  type CreateRoleInput,
  type SetRolePermissionsInput,
  type UpdateRoleInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { AuthStateService } from '../../auth/auth-state.service.js';
import { Errors } from '../../common/errors/app-exception.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { RolesRepository, type RoleRow } from './roles.repository.js';

const RESOURCE = 'role';
const ROLE_MANAGE = 'role:manage';

/**
 * Quản lý vai trò và ma trận quyền (role:manage – chỉ SUPER_ADMIN). Role/permission mới chỉ cần
 * thêm vào DB, không sửa code: guard so khớp chuỗi `resource:action` (RBAC_DESIGN §7).
 */
@Injectable()
export class RolesService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: RolesRepository,
    private readonly audit: AuditService,
    private readonly authState: AuthStateService,
  ) {}

  async list() {
    return this.repo.list();
  }

  async permissions() {
    return this.repo.permissions();
  }

  private async get(id: string): Promise<RoleRow> {
    const row = await this.repo.findById(id);
    if (!row) throw Errors.notFound('Vai trò');
    return row;
  }

  /** Mã quyền phải tồn tại; `role:manage` chỉ dành cho role level cao nhất (luật 4). */
  private async resolvePermissions(codes: string[], level: number) {
    const found = await this.repo.permissionsByCodes(codes);
    const missing = codes.filter((c) => !found.some((p) => p.code === c));
    if (missing.length) {
      throw Errors.validation([
        {
          field: 'permissionCodes',
          code: 'not_found',
          message: `Quyền không tồn tại: ${missing.join(', ')}`,
        },
      ]);
    }
    if (codes.includes(ROLE_MANAGE) && level < SUPER_ADMIN_LEVEL) {
      throw Errors.privilegeEscalation(`Chỉ vai trò cấp cao nhất được có quyền ${ROLE_MANAGE}`);
    }
    return found;
  }

  async create(input: CreateRoleInput) {
    if (await this.repo.codeExists(input.code)) {
      throw Errors.conflict('Mã vai trò đã tồn tại', [
        { field: 'code', code: 'duplicate', message: 'Mã vai trò đã tồn tại' },
      ]);
    }
    const perms = await this.resolvePermissions(input.permissionCodes, input.level);
    return this.db.transaction(async (tx) => {
      const role = await this.repo.insert(tx, {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        level: input.level,
        isSystem: false,
        isAssignable: true,
      });
      await this.repo.replacePermissions(
        tx,
        role.id,
        perms.map((p) => p.id),
      );
      await this.audit.record(tx, {
        action: 'ROLE_CREATE',
        resourceType: RESOURCE,
        resourceId: role.id,
        after: { ...role, permissions: input.permissionCodes },
      });
      return { ...role, permissions: input.permissionCodes.slice().sort() };
    });
  }

  async update(id: string, input: UpdateRoleInput) {
    const current = await this.get(id);
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && { description: input.description }),
      });
      await this.audit.record(tx, {
        action: 'ROLE_UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, row),
      });
      return row;
    });
  }

  async setPermissions(id: string, input: SetRolePermissionsInput) {
    const role = await this.get(id);
    if (role.code === 'GUEST' && input.permissionCodes.length) {
      throw Errors.validation([
        {
          field: 'permissionCodes',
          code: 'guest',
          message: 'GUEST là người chưa đăng nhập, không gán quyền được',
        },
      ]);
    }
    if (role.code === 'SUPER_ADMIN' && !input.permissionCodes.includes(ROLE_MANAGE)) {
      throw Errors.conflict(`Không được gỡ ${ROLE_MANAGE} khỏi SUPER_ADMIN (mất quyền quản trị)`);
    }
    const perms = await this.resolvePermissions(input.permissionCodes, role.level);
    const { before, userIds } = await this.db.transaction(async (tx) => {
      const previous = await this.repo.permissionCodesOf(id, tx);
      await this.repo.replacePermissions(
        tx,
        id,
        perms.map((p) => p.id),
      );
      await this.audit.record(tx, {
        action: 'PERMISSION_CHANGE',
        resourceType: RESOURCE,
        resourceId: id,
        before: { permissions: previous },
        after: { permissions: input.permissionCodes.slice().sort() },
        metadata: {
          added: input.permissionCodes.filter((c) => !previous.includes(c)),
          removed: previous.filter((c) => !input.permissionCodes.includes(c)),
        },
      });
      return { before: previous, userIds: await this.repo.userIdsWithRole(id, tx) };
    });
    // Có hiệu lực ngay với mọi user có role này (xóa cache quyền).
    await this.authState.invalidate(...userIds);
    return { id, code: role.code, previous: before, permissions: input.permissionCodes.sort() };
  }

  async remove(id: string): Promise<void> {
    const role = await this.get(id);
    if (role.isSystem) throw Errors.conflict('Không xóa được vai trò hệ thống');
    const userIds = await this.repo.userIdsWithRole(id);
    if (userIds.length) {
      throw Errors.referenceConflict(`Vai trò đang được gán cho ${userIds.length} tài khoản`);
    }
    await this.db.transaction(async (tx) => {
      await this.repo.delete(tx, id);
      await this.audit.record(tx, {
        action: 'ROLE_DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: role,
      });
    });
  }
}

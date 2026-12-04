import { Injectable } from '@nestjs/common';
import {
  passwordContainsEmail,
  type AdminUserListQuery,
  type CreateUserInput,
  type UpdateUserInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { requestContext } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import { hashPassword } from '../../common/utils/password.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { UsersRepository } from './users.repository.js';

const RESOURCE = 'user';
/** Tài khoản tạo mới nhận role USER; gán role khác ở GĐ3 (có kiểm tra chống nâng quyền). */
const DEFAULT_ROLE = 'USER';

@Injectable()
export class UsersService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: UsersRepository,
    private readonly audit: AuditService,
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

  async create(input: CreateUserInput) {
    if (passwordContainsEmail(input.password, input.email)) {
      throw Errors.validation([
        { field: 'password', code: 'contains_email', message: 'Mật khẩu không được chứa email' },
      ]);
    }
    if (await this.repo.emailExists(input.email)) {
      throw Errors.conflict('Email đã được sử dụng', [
        { field: 'email', code: 'duplicate', message: 'Email đã tồn tại' },
      ]);
    }
    const passwordHash = await hashPassword(input.password);
    const actor = requestContext.actorId();
    return this.db.transaction(async (tx) => {
      const user = await this.repo.insert(tx, {
        email: input.email,
        fullName: input.fullName,
        phone: input.phone ?? null,
        passwordHash,
        createdBy: actor,
        updatedBy: actor,
      });
      const roleId = await this.repo.roleIdByCode(DEFAULT_ROLE, tx);
      if (!roleId) throw Errors.unavailable('Chưa seed vai trò hệ thống');
      await this.repo.addRole(tx, user.id, roleId, actor);
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE,
        resourceId: user.id,
        after: user,
      });
      return user;
    });
  }

  async update(id: string, input: UpdateUserInput) {
    const current = await this.get(id);
    return this.db.transaction(async (tx) => {
      const user = await this.repo.update(tx, id, {
        ...input,
        updatedBy: requestContext.actorId(),
      });
      const { roles: _roles, ...before } = current;
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(before, user),
      });
      return user;
    });
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    if (requestContext.actorId() === id)
      throw Errors.badRequest('Không thể tự xóa tài khoản của mình');
    if (current.roles.some((r) => r.code === 'SUPER_ADMIN')) {
      throw Errors.forbidden('Không thể xóa tài khoản SUPER_ADMIN');
    }
    await this.db.transaction(async (tx) => {
      // Xóa mềm + vô hiệu hóa phiên (token_version tăng ở GĐ3 khi có JWT).
      await this.repo.update(tx, id, {
        deletedAt: new Date(),
        status: 'LOCKED',
        updatedBy: requestContext.actorId(),
      });
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
  }
}

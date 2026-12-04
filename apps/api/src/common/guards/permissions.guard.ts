import { Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { AppEnv } from '../../config/env.js';
import { requestContext } from '../context/request-context.js';
import { AUTH_ONLY_KEY, IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators.js';
import { Errors } from '../errors/app-exception.js';

/**
 * Guard toàn cục, MẶC ĐỊNH TỪ CHỐI (RBAC_DESIGN §1):
 * - @Public() → cho qua.
 * - Không @Public và không khai báo quyền → 403 (endpoint thiếu khai báo là lỗi lập trình).
 * - Có khai báo quyền: GĐ2 chưa có đăng nhập; RBAC_ENFORCEMENT=off (chỉ dev/test) cho qua,
 *   ngược lại 401. GĐ3 thay bằng kiểm tra JWT + permission thật.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);
  private warned = false;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const permissions = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      targets,
    );
    const authOnly = this.reflector.getAllAndOverride<boolean | undefined>(AUTH_ONLY_KEY, targets);
    if (!permissions?.length && !authOnly) {
      throw Errors.forbidden('Endpoint chưa khai báo quyền truy cập');
    }

    const user = requestContext.get().user;
    if (user) {
      if (!(permissions ?? []).every((p) => user.permissions.has(p))) throw Errors.forbidden();
      return true;
    }

    if (permissions?.length && this.config.get('RBAC_ENFORCEMENT', { infer: true }) === 'off') {
      if (!this.warned) {
        this.logger.warn(
          'RBAC_ENFORCEMENT=off: bỏ qua kiểm tra quyền (chỉ dùng cho GĐ2, development/test)',
        );
        this.warned = true;
      }
      return true;
    }
    throw Errors.unauthenticated();
  }
}

import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { requestContext } from '../context/request-context.js';
import {
  ANY_PERMISSIONS_KEY,
  AUTH_ONLY_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../decorators/auth.decorators.js';
import { Errors } from '../errors/app-exception.js';

/**
 * Guard toàn cục thứ hai, MẶC ĐỊNH TỪ CHỐI (RBAC_DESIGN §1):
 * - @Public() → cho qua (user có thể đã được JwtAuthGuard gắn nếu gửi token).
 * - Không @Public và không khai báo quyền → 403 (endpoint thiếu khai báo là lỗi lập trình; RB-02).
 * - Chưa đăng nhập → 401. Thiếu permission → 403.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const all = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, targets);
    const any = this.reflector.getAllAndOverride<string[] | undefined>(
      ANY_PERMISSIONS_KEY,
      targets,
    );
    const authOnly = this.reflector.getAllAndOverride<boolean | undefined>(AUTH_ONLY_KEY, targets);
    if (!all?.length && !any?.length && !authOnly) {
      throw Errors.forbidden('Endpoint chưa khai báo quyền truy cập');
    }

    const user = requestContext.get().user;
    if (!user) throw Errors.unauthenticated();
    if (all?.length && !all.every((p) => user.permissions.has(p))) throw Errors.forbidden();
    if (any?.length && !any.some((p) => user.permissions.has(p))) throw Errors.forbidden();
    return true;
  }
}

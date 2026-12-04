import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AuthStateService } from '../../auth/auth-state.service.js';
import { TokenService } from '../../auth/token.service.js';
import { requestContext } from '../context/request-context.js';
import { Errors } from '../errors/app-exception.js';

/**
 * Guard toàn cục thứ nhất: đọc `Authorization: Bearer …`, xác minh JWT và gắn user vào ngữ cảnh.
 * Không có token → đi tiếp ẩn danh (PermissionsGuard quyết định). Token sai/hết hạn, token_version
 * cũ (đổi mật khẩu, khóa, đăng xuất mọi nơi), tài khoản bị khóa/xóa → 401 (AU-08, AU-10).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly state: AuthStateService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    if (!header) return true;
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match?.[1]) throw Errors.unauthenticated('Access token không hợp lệ');

    const claims = await this.tokens.verifyAccess(match[1]);
    if (!claims) throw Errors.unauthenticated('Phiên đăng nhập đã hết hạn hoặc không hợp lệ');
    const state = await this.state.get(claims.sub);
    if (!state || state.deleted || state.status !== 'ACTIVE' || state.tokenVersion !== claims.tv) {
      throw Errors.unauthenticated('Phiên đăng nhập đã hết hạn hoặc không hợp lệ');
    }
    requestContext.setUser({
      id: state.id,
      email: state.email,
      fullName: state.fullName,
      roles: state.roles,
      level: state.level,
      permissions: new Set(state.permissions),
      sessionId: claims.sid,
    });
    return true;
  }
}

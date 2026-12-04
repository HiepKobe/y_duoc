import {
  applyDecorators,
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Permission } from '@yduoc/shared';
import { requestContext, type AuthUser } from '../context/request-context.js';
import { Errors } from '../errors/app-exception.js';

export const IS_PUBLIC_KEY = 'yd:isPublic';
export const PERMISSIONS_KEY = 'yd:permissions';
export const AUTH_ONLY_KEY = 'yd:authOnly';
export const ANY_PERMISSIONS_KEY = 'yd:anyPermissions';

/** Endpoint công khai, không cần đăng nhập. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Yêu cầu tất cả permission được liệt kê (RBAC_DESIGN). */
export const RequirePermissions = (...permissions: [Permission, ...Permission[]]) =>
  applyDecorators(
    SetMetadata(PERMISSIONS_KEY, permissions),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' }),
    ApiForbiddenResponse({ description: `Thiếu quyền: ${permissions.join(', ')}` }),
  );

/**
 * Yêu cầu ít nhất một permission trong danh sách; service kiểm tra tiếp permission cụ thể
 * theo dữ liệu (ví dụ duyệt revision: `<entity>:verify` + `<entity>:publish`).
 */
export const RequireAnyPermission = (...permissions: [Permission, ...Permission[]]) =>
  applyDecorators(
    SetMetadata(ANY_PERMISSIONS_KEY, permissions),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' }),
    ApiForbiddenResponse({ description: `Cần một trong: ${permissions.join(', ')}` }),
  );

/** Chỉ cần đăng nhập (endpoint /me/*). */
export const RequireAuth = () =>
  applyDecorators(
    SetMetadata(AUTH_ONLY_KEY, true),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' }),
  );

/**
 * User hiện tại. Endpoint không @Public luôn có user (guard đã chặn), nên trả `AuthUser`;
 * dùng trên endpoint @Public → 401 nếu chưa đăng nhập.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, _ctx: ExecutionContext): AuthUser => {
    const user = requestContext.get().user;
    if (!user) throw Errors.unauthenticated();
    return user;
  },
);

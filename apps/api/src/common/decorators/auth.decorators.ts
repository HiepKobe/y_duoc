import {
  applyDecorators,
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Permission } from '@yduoc/shared';
import { requestContext, type AuthUser } from '../context/request-context.js';

export const IS_PUBLIC_KEY = 'yd:isPublic';
export const PERMISSIONS_KEY = 'yd:permissions';
export const AUTH_ONLY_KEY = 'yd:authOnly';

/** Endpoint công khai, không cần đăng nhập. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Yêu cầu tất cả permission được liệt kê (RBAC_DESIGN). Guard thật hoạt động từ GĐ3. */
export const RequirePermissions = (...permissions: [Permission, ...Permission[]]) =>
  applyDecorators(
    SetMetadata(PERMISSIONS_KEY, permissions),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' }),
    ApiForbiddenResponse({ description: `Thiếu quyền: ${permissions.join(', ')}` }),
  );

/** Chỉ cần đăng nhập (endpoint /me/*). */
export const RequireAuth = () =>
  applyDecorators(
    SetMetadata(AUTH_ONLY_KEY, true),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' }),
  );

/** User hiện tại (undefined nếu chưa đăng nhập). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, _ctx: ExecutionContext): AuthUser | undefined => requestContext.get().user,
);

import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { AppEnv } from '../../config/env.js';
import { requestContext, type AuthUser } from '../context/request-context.js';
import { AUTH_ONLY_KEY, IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators.js';
import { PermissionsGuard } from './permissions.guard.js';

function contextWith(meta: Record<string, unknown>): ExecutionContext {
  const handler = () => undefined;
  for (const [key, value] of Object.entries(meta)) Reflect.defineMetadata(key, value, handler);
  return { getHandler: () => handler, getClass: () => class {} } as unknown as ExecutionContext;
}

function guard(rbac: 'on' | 'off') {
  const config = { get: vi.fn().mockReturnValue(rbac) } as unknown as ConfigService<AppEnv, true>;
  return new PermissionsGuard(new Reflector(), config);
}

const user = (perms: string[]): AuthUser => ({
  id: 'u1',
  email: 'a@b.c',
  permissions: new Set(perms),
});

describe('PermissionsGuard (mặc định từ chối)', () => {
  it('@Public → cho qua', () => {
    expect(guard('on').canActivate(contextWith({ [IS_PUBLIC_KEY]: true }))).toBe(true);
  });

  it('endpoint không khai báo quyền → 403 kể cả khi RBAC off', () => {
    expect(() => guard('off').canActivate(contextWith({}))).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('RBAC on, chưa đăng nhập → 401', () => {
    expect(() =>
      guard('on').canActivate(contextWith({ [PERMISSIONS_KEY]: ['product:read'] })),
    ).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
  });

  it('RBAC off (GĐ2) → endpoint có khai báo quyền được qua', () => {
    expect(guard('off').canActivate(contextWith({ [PERMISSIONS_KEY]: ['product:read'] }))).toBe(
      true,
    );
  });

  it('RBAC off nhưng endpoint chỉ cần đăng nhập → vẫn 401', () => {
    expect(() => guard('off').canActivate(contextWith({ [AUTH_ONLY_KEY]: true }))).toThrow(
      expect.objectContaining({ code: 'UNAUTHENTICATED' }),
    );
  });

  it('có user: thiếu quyền → 403, đủ quyền → qua', () => {
    const ctx = contextWith({ [PERMISSIONS_KEY]: ['product:read', 'product:update'] });
    requestContext.run({ user: user(['product:read']) }, () => {
      expect(() => guard('on').canActivate(ctx)).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });
    requestContext.run({ user: user(['product:read', 'product:update']) }, () => {
      expect(guard('on').canActivate(ctx)).toBe(true);
    });
  });
});

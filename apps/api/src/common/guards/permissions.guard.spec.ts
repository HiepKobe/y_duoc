import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { requestContext, type AuthUser } from '../context/request-context.js';
import {
  ANY_PERMISSIONS_KEY,
  AUTH_ONLY_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../decorators/auth.decorators.js';
import { PermissionsGuard } from './permissions.guard.js';

function contextWith(meta: Record<string, unknown>): ExecutionContext {
  const handler = () => undefined;
  for (const [key, value] of Object.entries(meta)) Reflect.defineMetadata(key, value, handler);
  return { getHandler: () => handler, getClass: () => class {} } as unknown as ExecutionContext;
}

const guard = () => new PermissionsGuard(new Reflector());

const user = (perms: string[]): AuthUser => ({
  id: 'u1',
  email: 'a@b.c',
  fullName: 'A',
  roles: ['EDITOR'],
  level: 50,
  sessionId: 's1',
  permissions: new Set(perms),
});

describe('PermissionsGuard (mặc định từ chối)', () => {
  it('@Public → cho qua, kể cả chưa đăng nhập', () => {
    expect(guard().canActivate(contextWith({ [IS_PUBLIC_KEY]: true }))).toBe(true);
  });

  it('endpoint không khai báo quyền → 403 kể cả khi đã đăng nhập', () => {
    requestContext.run({ user: user(['product:read']) }, () => {
      expect(() => guard().canActivate(contextWith({}))).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });
  });

  it('chưa đăng nhập → 401 (cả endpoint chỉ cần đăng nhập)', () => {
    for (const meta of [{ [PERMISSIONS_KEY]: ['product:read'] }, { [AUTH_ONLY_KEY]: true }]) {
      expect(() => guard().canActivate(contextWith(meta))).toThrow(
        expect.objectContaining({ code: 'UNAUTHENTICATED' }),
      );
    }
  });

  it('cần tất cả quyền: thiếu một → 403, đủ → qua', () => {
    const ctx = contextWith({ [PERMISSIONS_KEY]: ['product:read', 'product:update'] });
    requestContext.run({ user: user(['product:read']) }, () => {
      expect(() => guard().canActivate(ctx)).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });
    requestContext.run({ user: user(['product:read', 'product:update']) }, () => {
      expect(guard().canActivate(ctx)).toBe(true);
    });
  });

  it('cần một trong các quyền', () => {
    const ctx = contextWith({ [ANY_PERMISSIONS_KEY]: ['product:verify', 'article:verify'] });
    requestContext.run({ user: user(['article:verify']) }, () => {
      expect(guard().canActivate(ctx)).toBe(true);
    });
    requestContext.run({ user: user(['article:read']) }, () => {
      expect(() => guard().canActivate(ctx)).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });
  });

  it('chỉ cần đăng nhập → user bất kỳ được qua', () => {
    requestContext.run({ user: user([]) }, () => {
      expect(guard().canActivate(contextWith({ [AUTH_ONLY_KEY]: true }))).toBe(true);
    });
  });
});

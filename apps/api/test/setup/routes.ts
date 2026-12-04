import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import {
  ANY_PERMISSIONS_KEY,
  AUTH_ONLY_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../../src/common/decorators/auth.decorators.js';

export interface RouteInfo {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  isPublic: boolean;
  authOnly: boolean;
  /** Cần tất cả. */
  permissions: string[];
  /** Cần một trong. */
  anyPermissions: string[];
}

const METHODS: Partial<Record<RequestMethod, RouteInfo['method']>> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
};

const join = (...parts: string[]) =>
  `/${parts
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .join('/')}`;

/** Liệt kê mọi route HTTP của app kèm metadata phân quyền (RB-02). */
export function collectRoutes(app: INestApplication): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const ctrl = wrapper.metatype as (new (...args: unknown[]) => unknown) | null;
      if (!ctrl) continue;
      const base = (Reflect.getMetadata(PATH_METADATA, ctrl) as string | undefined) ?? '';
      const proto = ctrl.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = proto[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const methodNo = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        const method = methodNo === undefined ? undefined : METHODS[methodNo];
        if (!method || sub === undefined) continue;
        const meta = <T>(key: string) =>
          (Reflect.getMetadata(key, handler) ?? Reflect.getMetadata(key, ctrl)) as T | undefined;
        routes.push({
          method,
          path: join('api/v1', base, sub),
          isPublic: !!meta<boolean>(IS_PUBLIC_KEY),
          authOnly: !!meta<boolean>(AUTH_ONLY_KEY),
          permissions: meta<string[]>(PERMISSIONS_KEY) ?? [],
          anyPermissions: meta<string[]>(ANY_PERMISSIONS_KEY) ?? [],
        });
      }
    }
  }
  return routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

const DUMMY_UUID = '01a24011-0000-7000-8000-00000000abcd';

/** Thay tham số đường dẫn bằng giá trị hợp lệ về định dạng (để request đi tới guard/handler). */
export function concretePath(path: string): string {
  return path
    .replace(':factType', 'INDICATIONS')
    .replace(/:slug\b/g, 'khong-ton-tai')
    .replace(/:[A-Za-z]+/g, DUMMY_UUID);
}

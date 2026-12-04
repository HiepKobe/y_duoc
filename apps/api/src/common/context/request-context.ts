import { AsyncLocalStorage } from 'node:async_hooks';

export interface AuthUser {
  id: string;
  email: string;
  permissions: ReadonlySet<string>;
}

export interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
  user?: AuthUser;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Ngữ cảnh request hiện tại (dùng cho audit log); ngoài request trả về object rỗng. */
export const requestContext = {
  run<T>(ctx: RequestContext, fn: () => T): T {
    return storage.run(ctx, fn);
  },
  get(): RequestContext {
    return storage.getStore() ?? {};
  },
  actorId(): string | null {
    return storage.getStore()?.user?.id ?? null;
  },
};

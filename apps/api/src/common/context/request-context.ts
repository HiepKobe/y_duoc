import { AsyncLocalStorage } from 'node:async_hooks';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: readonly string[];
  /** Level lớn nhất trong các role (RBAC_DESIGN §4.1). */
  level: number;
  permissions: ReadonlySet<string>;
  /** Refresh token family của phiên hiện tại (claim `sid`). */
  sessionId: string;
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
  /** Gắn user sau khi xác thực (store là object, mutate để guard → handler dùng chung). */
  setUser(user: AuthUser): void {
    const store = storage.getStore();
    if (store) store.user = user;
  },
};

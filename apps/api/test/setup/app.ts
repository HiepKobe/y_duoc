import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { RoleCode } from '@yduoc/shared';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { hashPassword } from '../../src/common/utils/password.js';
import { DRIZZLE, type Db } from '../../src/database/database.module.js';
import { roles, userRoles, users } from '../../src/database/schema/index.js';
import { setupApp } from '../../src/setup-app.js';
import { TEST_SUPER_ADMIN } from './constants.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
/** Client HTTP; nếu có token thì tự gắn `Authorization: Bearer`. */
export type Client = Record<Method, (url: string) => request.Test>;

export interface TestUser {
  id: string;
  email: string;
  password: string;
  token: string;
  http: Client;
}

export interface TestApp {
  app: NestExpressApplication;
  /** Đăng nhập sẵn bằng SUPER_ADMIN (toàn quyền). */
  http: Client;
  /** Không đăng nhập. */
  anon: Client;
  db: Db;
  as: (token: string) => Client;
  login: (email: string, password: string) => Promise<string>;
  /** Tạo tài khoản với các role cho trước (ghi thẳng DB) và đăng nhập. */
  createUser: (roleCodes: RoleCode[], label?: string) => Promise<TestUser>;
  close: () => Promise<void>;
}

export const TEST_USER_PASSWORD = 'Test-User-Passw0rd!';

/** App đầy đủ như production (cùng setupApp) trên DB container. */
export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  setupApp(app);
  await app.init();
  const server = app.getHttpServer();
  const db = app.get<Db>(DRIZZLE);

  const client = (token?: string): Client => {
    const wrap = (method: Method) => (url: string) => {
      const test = request(server)[method](url);
      return token ? test.set('Authorization', `Bearer ${token}`) : test;
    };
    return {
      get: wrap('get'),
      post: wrap('post'),
      put: wrap('put'),
      patch: wrap('patch'),
      delete: wrap('delete'),
    };
  };

  const login = async (email: string, password: string): Promise<string> => {
    const res = await request(server).post('/api/v1/auth/login').send({ email, password });
    if (res.status !== 200) {
      throw new Error(`Đăng nhập ${email} thất bại: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  };

  const passwordHash = await hashPassword(TEST_USER_PASSWORD);
  const createUser = async (roleCodes: RoleCode[], label = 'user'): Promise<TestUser> => {
    const email = `${label.toLowerCase()}-${uniq()}@test.local`;
    const [user] = await db
      .insert(users)
      .values({ email, fullName: `Test ${label}`, passwordHash })
      .returning({ id: users.id });
    if (!user) throw new Error('Không tạo được user test');
    if (roleCodes.length) {
      const found = await db
        .select({ id: roles.id })
        .from(roles)
        .where(inArray(roles.code, roleCodes));
      await db.insert(userRoles).values(found.map((r) => ({ userId: user.id, roleId: r.id })));
    }
    const token = await login(email, TEST_USER_PASSWORD);
    return { id: user.id, email, password: TEST_USER_PASSWORD, token, http: client(token) };
  };

  const adminToken = await login(TEST_SUPER_ADMIN.email, TEST_SUPER_ADMIN.password);
  return {
    app,
    http: client(adminToken),
    anon: client(),
    db,
    as: client,
    login,
    createUser,
    close: () => app.close(),
  };
}

/** Hậu tố ngẫu nhiên để test không đụng dữ liệu của nhau. */
export const uniq = () => Math.random().toString(36).slice(2, 8);

/** Id người dùng theo email (tiện cho test). */
export async function userIdByEmail(db: Db, email: string): Promise<string> {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!row) throw new Error(`Không có user ${email}`);
  return row.id;
}

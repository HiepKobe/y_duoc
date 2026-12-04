import type { ConfigService } from '@nestjs/config';
import { SignJWT, UnsecuredJWT } from 'jose';
import type { AppEnv } from '../config/env.js';
import { TokenService } from './token.service.js';

const SECRET = 'unit-test-secret-0123456789-abcdefghijkl';

function tokens(ttl = 900) {
  const values: Record<string, unknown> = {
    JWT_ACCESS_SECRET: SECRET,
    JWT_ACCESS_TTL_SECONDS: ttl,
  };
  const config = { get: (k: string) => values[k] } as unknown as ConfigService<AppEnv, true>;
  return new TokenService(config);
}

const claims = { sub: '0193a000-0000-7000-8000-000000000001', sid: 'fam-1', tv: 3 };

describe('TokenService (AU-10)', () => {
  it('ký và xác minh access token', async () => {
    const svc = tokens();
    const token = await svc.signAccess(claims);
    await expect(svc.verifyAccess(token)).resolves.toEqual(claims);
  });

  it('từ chối chữ ký sai, thuật toán none, token hết hạn, token rác', async () => {
    const svc = tokens();
    const forged = await new SignJWT({ sid: 'fam-1', tv: 3 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer('yduoc-api')
      .setAudience('yduoc')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('another-secret-0123456789-abcdefghijklmn'));
    expect(await svc.verifyAccess(forged)).toBeUndefined();

    const none = new UnsecuredJWT({ sid: 'fam-1', tv: 3 })
      .setSubject(claims.sub)
      .setIssuer('yduoc-api')
      .setAudience('yduoc')
      .setIssuedAt()
      .setExpirationTime('5m')
      .encode();
    expect(await svc.verifyAccess(none)).toBeUndefined();

    const expired = await new SignJWT({ sid: 'fam-1', tv: 3 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer('yduoc-api')
      .setAudience('yduoc')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRET));
    expect(await svc.verifyAccess(expired)).toBeUndefined();

    expect(await svc.verifyAccess('khong-phai-jwt')).toBeUndefined();
  });
});

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errors as joseErrors, jwtVerify, SignJWT } from 'jose';
import type { AppEnv } from '../config/env.js';

const ISSUER = 'yduoc-api';
const AUDIENCE = 'yduoc';
const ALGORITHM = 'HS256';

export interface AccessClaims {
  /** user id */
  sub: string;
  /** refresh token family (phiên) */
  sid: string;
  /** token_version tại thời điểm cấp */
  tv: number;
}

/**
 * Access token JWT HS256 ngắn hạn (SYSTEM_ARCHITECTURE §4.3). Chỉ chấp nhận đúng thuật toán HS256,
 * issuer/audience cố định → token `alg: none`, ký sai, hết hạn đều bị từ chối (AU-10).
 */
@Injectable()
export class TokenService {
  private readonly secret: Uint8Array;
  readonly accessTtlSeconds: number;

  constructor(config: ConfigService<AppEnv, true>) {
    this.secret = new TextEncoder().encode(config.get('JWT_ACCESS_SECRET', { infer: true }));
    this.accessTtlSeconds = config.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
  }

  signAccess(claims: AccessClaims): Promise<string> {
    return new SignJWT({ sid: claims.sid, tv: claims.tv })
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtlSeconds}s`)
      .sign(this.secret);
  }

  /** Trả claims hoặc `undefined` nếu token không hợp lệ (không phân biệt lý do ra ngoài). */
  async verifyAccess(token: string): Promise<AccessClaims | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      const { sub, sid, tv } = payload;
      if (typeof sub !== 'string' || typeof sid !== 'string' || typeof tv !== 'number') {
        return undefined;
      }
      return { sub, sid, tv };
    } catch (err) {
      if (err instanceof joseErrors.JOSEError || err instanceof TypeError) return undefined;
      throw err;
    }
  }
}

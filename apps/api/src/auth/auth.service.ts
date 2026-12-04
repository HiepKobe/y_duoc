import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v7 as uuidv7 } from 'uuid';
import {
  passwordContainsEmail,
  type AccessTokenResponse,
  type AuthMe,
  type ChangePasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from '@yduoc/shared';
import { AuditService } from '../audit/audit.service.js';
import type { AuthUser } from '../common/context/request-context.js';
import { requestContext } from '../common/context/request-context.js';
import { Errors } from '../common/errors/app-exception.js';
import { hashPassword, verifyPassword } from '../common/utils/password.js';
import type { AppEnv } from '../config/env.js';
import { InjectDb, type Db, type DbExecutor } from '../database/database.module.js';
import { StorageService } from '../storage/storage.service.js';
import { AuthStateService } from './auth-state.service.js';
import { AuthRepository } from './auth.repository.js';
import { randomToken, sha256Hex } from './crypto.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { MailService } from './mail/mail.service.js';
import { TokenService } from './token.service.js';

export interface IssuedSession {
  access: AccessTokenResponse;
  refreshToken: string;
}

type ResetPurpose = 'reset' | 'invite';

const DEFAULT_ROLE = 'USER';

/**
 * Xác thực (API_DOCUMENTATION §5, SYSTEM_ARCHITECTURE §4.3):
 * access token JWT ngắn hạn + refresh token xoay vòng (rotate) theo family, lưu SHA-256 trong DB.
 */
@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  /** Hash giả để thời gian phản hồi khi email không tồn tại tương đương email có thật (AU-04). */
  private dummyHash = '';
  private readonly refreshTtlMs: number;

  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: AuthRepository,
    private readonly tokens: TokenService,
    private readonly state: AuthStateService,
    private readonly throttle: LoginThrottleService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {
    this.refreshTtlMs = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 86_400_000;
  }

  async onModuleInit(): Promise<void> {
    this.dummyHash = await hashPassword(randomToken());
  }

  get refreshMaxAgeMs(): number {
    return this.refreshTtlMs;
  }

  /* ---------------- Đăng ký / đăng nhập ---------------- */

  async register(input: RegisterInput) {
    if (await this.repo.emailExists(input.email)) {
      throw Errors.conflict('Email đã được sử dụng', [
        { field: 'email', code: 'duplicate', message: 'Email đã được đăng ký' },
      ]);
    }
    const passwordHash = await hashPassword(input.password);
    return this.db.transaction(async (tx) => {
      const user = await this.repo.insertUser(tx, {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
      });
      // Luôn và chỉ role USER (RBAC_DESIGN §4.1 luật 8).
      const roleId = await this.repo.roleIdByCode(tx, DEFAULT_ROLE);
      if (!roleId) throw Errors.unavailable('Chưa seed vai trò hệ thống');
      await this.repo.addRole(tx, user.id, roleId);
      await this.audit.record(tx, {
        action: 'USER_CREATE',
        resourceType: 'user',
        resourceId: user.id,
        after: { ...user, roles: [DEFAULT_ROLE] },
        metadata: { via: 'register' },
        actor: { id: user.id, email: user.email },
      });
      return user;
    });
  }

  async login(input: LoginInput): Promise<IssuedSession> {
    const ip = requestContext.get().ip;
    await this.throttle.assertAllowed(input.email, ip);

    const user = await this.repo.findCredentialsByEmail(input.email);
    // Luôn chạy argon2 (kể cả khi không có user) để không lộ email tồn tại qua thời gian phản hồi.
    const ok = await verifyPassword(user?.passwordHash ?? this.dummyHash, input.password);
    if (!user || !ok) {
      await this.throttle.recordFailure(input.email, ip);
      await this.recordLoginFailed(input.email, user?.id ?? null, 'INVALID_CREDENTIALS');
      throw Errors.invalidCredentials();
    }
    if (user.status !== 'ACTIVE') {
      await this.recordLoginFailed(input.email, user.id, 'ACCOUNT_LOCKED');
      throw Errors.accountLocked();
    }
    await this.throttle.reset(input.email, ip);

    const session = await this.db.transaction(async (tx) => {
      const issued = await this.issueSession(tx, user.id, user.tokenVersion);
      await this.repo.touchLogin(tx, user.id);
      await this.audit.record(tx, {
        action: 'LOGIN',
        resourceType: 'auth',
        resourceId: user.id,
        metadata: { sessionId: issued.familyId },
        actor: { id: user.id, email: user.email },
      });
      return issued;
    });
    return session;
  }

  /** LOGIN_FAILED ghi độc lập (không có transaction nghiệp vụ để rollback cùng). */
  private async recordLoginFailed(email: string, userId: string | null, reason: string) {
    await this.audit
      .record(this.db, {
        action: 'LOGIN_FAILED',
        resourceType: 'auth',
        resourceId: userId,
        metadata: { reason },
        actor: { id: null, email },
      })
      .catch((err: unknown) => this.logger.error({ err }, 'Không ghi được audit LOGIN_FAILED'));
  }

  /* ---------------- Refresh / logout ---------------- */

  /**
   * Xoay vòng refresh token. Token đã bị thay thế mà vẫn được dùng lại → nghi bị đánh cắp:
   * thu hồi cả family, audit TOKEN_REUSE, trả 401 (AU-06).
   */
  async refresh(rawToken: string | undefined): Promise<IssuedSession> {
    if (!rawToken) throw Errors.refreshInvalid();
    const tokenHash = sha256Hex(rawToken);
    const outcome = await this.db.transaction(async (tx) => {
      const row = await this.repo.findRefreshTokenForUpdate(tx, tokenHash);
      if (!row) return { kind: 'invalid' as const };
      if (row.revokedAt) {
        if (row.replacedById) {
          const revoked = await this.repo.revokeFamily(tx, row.familyId);
          await this.audit.record(tx, {
            action: 'TOKEN_REUSE',
            resourceType: 'auth',
            resourceId: row.userId,
            metadata: { sessionId: row.familyId, revokedTokens: revoked },
            actor: { id: row.userId, email: null },
          });
        }
        return { kind: 'invalid' as const };
      }
      if (row.expiresAt.getTime() <= Date.now()) return { kind: 'invalid' as const };

      const user = await this.repo.findCredentialsById(row.userId, tx);
      if (!user || user.status !== 'ACTIVE') {
        await this.repo.revokeFamily(tx, row.familyId);
        return { kind: 'invalid' as const };
      }
      const issued = await this.issueSession(tx, user.id, user.tokenVersion, row.familyId);
      await this.repo.markReplaced(tx, row.id, issued.refreshTokenId);
      return { kind: 'ok' as const, issued };
    });
    if (outcome.kind !== 'ok') throw Errors.refreshInvalid();
    return outcome.issued;
  }

  /** Thu hồi family của phiên hiện tại. Luôn thành công (idempotent). */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const row = await this.repo.findRefreshToken(sha256Hex(rawToken));
    if (!row) return;
    await this.db.transaction(async (tx) => {
      await this.repo.revokeFamily(tx, row.familyId);
      await this.audit.record(tx, {
        action: 'LOGOUT',
        resourceType: 'auth',
        resourceId: row.userId,
        metadata: { sessionId: row.familyId },
        actor: { id: row.userId, email: null },
      });
    });
  }

  /** Thu hồi mọi phiên + vô hiệu mọi access token (tăng token_version). */
  async logoutAll(user: AuthUser): Promise<void> {
    await this.db.transaction(async (tx) => {
      const revoked = await this.repo.revokeAllSessions(tx, user.id);
      await this.repo.bumpTokenVersion(tx, user.id);
      await this.audit.record(tx, {
        action: 'LOGOUT',
        resourceType: 'auth',
        resourceId: user.id,
        metadata: { all: true, revokedTokens: revoked },
      });
    });
    await this.state.invalidate(user.id);
  }

  /* ---------------- Thông tin phiên ---------------- */

  async me(user: AuthUser): Promise<AuthMe> {
    const profile = await this.repo.profile(user.id);
    if (!profile) throw Errors.unauthenticated();
    const thumb = profile.avatarVariants?.thumb?.key ?? profile.avatarKey;
    return {
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        phone: profile.phone,
        avatarUrl: thumb ? this.storage.getPublicUrl(thumb) : null,
      },
      roles: [...user.roles],
      permissions: [...user.permissions].sort(),
    };
  }

  /* ---------------- Mật khẩu ---------------- */

  /**
   * Đổi mật khẩu: thu hồi các phiên khác, giữ phiên hiện tại và trả access token mới
   * (token_version tăng nên access token cũ – kể cả của phiên này – hết hiệu lực).
   */
  async changePassword(user: AuthUser, input: ChangePasswordInput): Promise<AccessTokenResponse> {
    const current = await this.repo.findCredentialsById(user.id);
    if (!current) throw Errors.unauthenticated();
    if (!(await verifyPassword(current.passwordHash, input.currentPassword))) {
      throw Errors.validation([
        {
          field: 'currentPassword',
          code: 'invalid',
          message: 'Mật khẩu hiện tại không đúng',
        },
      ]);
    }
    this.assertPasswordNotEmail(input.newPassword, current.email, 'newPassword');
    const passwordHash = await hashPassword(input.newPassword);
    const tokenVersion = await this.db.transaction(async (tx) => {
      const tv = await this.repo.setPassword(tx, user.id, passwordHash);
      const revoked = await this.repo.revokeAllSessions(tx, user.id, [user.sessionId]);
      await this.audit.record(tx, {
        action: 'PASSWORD_CHANGE',
        resourceType: 'auth',
        resourceId: user.id,
        metadata: { revokedTokens: revoked },
      });
      return tv;
    });
    await this.state.invalidate(user.id);
    return this.accessResponse(
      await this.tokens.signAccess({ sub: user.id, sid: user.sessionId, tv: tokenVersion }),
    );
  }

  /** Luôn trả về như nhau dù email có tồn tại hay không (controller trả 202). */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.repo.findCredentialsByEmail(email);
    if (!user || user.status !== 'ACTIVE') return;
    await this.db.transaction(async (tx) => {
      await this.sendResetLink(tx, { id: user.id, email: user.email }, 'reset');
      await this.audit.record(tx, {
        action: 'PASSWORD_RESET_REQUEST',
        resourceType: 'auth',
        resourceId: user.id,
        actor: { id: null, email },
      });
    });
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const passwordHash = await hashPassword(input.newPassword);
    const userId = await this.db.transaction(async (tx) => {
      const id = await this.repo.consumeResetToken(tx, sha256Hex(input.token));
      if (!id) return undefined;
      const user = await this.repo.findCredentialsById(id, tx);
      if (!user || user.status !== 'ACTIVE') return undefined;
      this.assertPasswordNotEmail(input.newPassword, user.email, 'newPassword');
      await this.repo.setPassword(tx, id, passwordHash);
      await this.repo.invalidateResetTokens(tx, id);
      const revoked = await this.repo.revokeAllSessions(tx, id);
      await this.audit.record(tx, {
        action: 'PASSWORD_RESET',
        resourceType: 'auth',
        resourceId: id,
        metadata: { revokedTokens: revoked },
        actor: { id, email: user.email },
      });
      return id;
    });
    if (!userId) {
      throw Errors.badRequest('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn');
    }
    await this.state.invalidate(userId);
  }

  /**
   * Tạo token một lần và gửi liên kết. `invite`: tài khoản do admin tạo không kèm mật khẩu.
   * Gọi trong transaction của nghiệp vụ; email gửi sau khi ghi token.
   */
  async sendResetLink(
    tx: DbExecutor,
    user: { id: string; email: string },
    purpose: ResetPurpose,
  ): Promise<void> {
    const token = randomToken();
    const ttlMinutes =
      purpose === 'invite'
        ? this.config.get('INVITE_TTL_HOURS', { infer: true }) * 60
        : this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    await this.repo.invalidateResetTokens(tx, user.id);
    await this.repo.insertResetToken(tx, {
      userId: user.id,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
    });
    const link = `${this.config.get('WEB_URL', { infer: true }).replace(/\/+$/, '')}/dat-lai-mat-khau?token=${token}`;
    const expires = ttlMinutes >= 120 ? `${Math.round(ttlMinutes / 60)} giờ` : `${ttlMinutes} phút`;
    await this.mail.send(
      purpose === 'invite'
        ? {
            to: user.email,
            subject: 'Y Dược – Kích hoạt tài khoản',
            text: `Tài khoản của bạn đã được tạo. Đặt mật khẩu tại: ${link}\nLiên kết hết hạn sau ${expires}.`,
          }
        : {
            to: user.email,
            subject: 'Y Dược – Đặt lại mật khẩu',
            text: `Đặt lại mật khẩu tại: ${link}\nLiên kết dùng một lần, hết hạn sau ${expires}.\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
          },
    );
  }

  /* ---------------- Nội bộ ---------------- */

  private assertPasswordNotEmail(password: string, email: string, field: string): void {
    if (passwordContainsEmail(password, email)) {
      throw Errors.validation([
        { field, code: 'contains_email', message: 'Mật khẩu không được chứa email' },
      ]);
    }
  }

  private accessResponse(accessToken: string): AccessTokenResponse {
    return { accessToken, tokenType: 'Bearer', expiresIn: this.tokens.accessTtlSeconds };
  }

  private async issueSession(
    tx: DbExecutor,
    userId: string,
    tokenVersion: number,
    familyId: string = uuidv7(),
  ): Promise<IssuedSession & { familyId: string; refreshTokenId: string }> {
    const refreshToken = randomToken();
    const ctx = requestContext.get();
    const row = await this.repo.insertRefreshToken(tx, {
      userId,
      familyId,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + this.refreshTtlMs),
      userAgent: ctx.userAgent ?? null,
      ip: ctx.ip ?? null,
    });
    const accessToken = await this.tokens.signAccess({
      sub: userId,
      sid: familyId,
      tv: tokenVersion,
    });
    return {
      access: this.accessResponse(accessToken),
      refreshToken,
      familyId,
      refreshTokenId: row.id,
    };
  }
}

import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from '@yduoc/shared';
import type { AuthUser } from '../common/context/request-context.js';
import {
  CurrentUser,
  Public,
  RequireAuth,
  RequirePermissions,
} from '../common/decorators/auth.decorators.js';
import { Errors } from '../common/errors/app-exception.js';
import type { AppEnv } from '../config/env.js';
import { AuthService } from './auth.service.js';
import {
  clearSessionCookies,
  readCookie,
  REFRESH_COOKIE,
  setSessionCookies,
  type SessionCookieConfig,
} from './cookies.js';
import { RateLimit, RateLimitGuard } from './rate-limit.guard.js';

/** Endpoint dùng cookie phải kèm header tùy biến → bắt buộc CORS preflight, chặn CSRF (SYSTEM_ARCHITECTURE §6). */
function assertCsrfHeader(req: Request): void {
  if (!req.headers['x-requested-with']) {
    throw Errors.forbidden('Thiếu header X-Requested-With');
  }
}

const CREDENTIAL_LIMIT = {
  bucket: 'auth',
  limitFrom: 'AUTH_RATE_LIMIT_PER_MINUTE',
  windowSeconds: 60,
} as const;

const csrfHeader = ApiHeader({ name: 'X-Requested-With', required: true, example: 'fetch' });

@ApiTags('auth')
@Controller('auth')
@UseGuards(RateLimitGuard)
export class AuthController {
  private readonly cookie: SessionCookieConfig;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<AppEnv, true>,
  ) {
    this.cookie = {
      secure: config.get('AUTH_COOKIE_SECURE', { infer: true }),
      maxAgeMs: auth.refreshMaxAgeMs,
    };
  }

  @Post('register')
  @Public()
  @RateLimit(CREDENTIAL_LIMIT)
  @ApiOperation({ summary: 'Đăng ký (luôn nhận role USER)' })
  async register(@Body({ schema: registerSchema }) body: RegisterInput) {
    return { data: await this.auth.register(body) };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @RateLimit(CREDENTIAL_LIMIT)
  @ApiOperation({ summary: 'Đăng nhập → access token + cookie refresh (httpOnly)' })
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.login(body);
    setSessionCookies(res, session.refreshToken, this.cookie);
    return { data: session.access };
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @csrfHeader
  @ApiOperation({ summary: 'Đổi refresh token (rotate) lấy access token mới' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    try {
      const session = await this.auth.refresh(readCookie(req, REFRESH_COOKIE));
      setSessionCookies(res, session.refreshToken, this.cookie);
      return { data: session.access };
    } catch (err) {
      clearSessionCookies(res, this.cookie);
      throw err;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @csrfHeader
  @ApiOperation({ summary: 'Đăng xuất phiên hiện tại (thu hồi refresh token family)' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    assertCsrfHeader(req);
    await this.auth.logout(readCookie(req, REFRESH_COOKIE));
    clearSessionCookies(res, this.cookie);
  }

  @Post('logout-all')
  @RequireAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Đăng xuất mọi thiết bị' })
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logoutAll(user);
    clearSessionCookies(res, this.cookie);
  }

  @Get('me')
  @RequireAuth()
  @ApiOperation({ summary: 'User hiện tại + roles + permissions' })
  async me(@CurrentUser() user: AuthUser) {
    return { data: await this.auth.me(user) };
  }

  @Post('change-password')
  @HttpCode(200)
  @RequirePermissions('profile:update_own')
  @ApiOperation({ summary: 'Đổi mật khẩu (thu hồi các phiên khác, trả access token mới)' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body({ schema: changePasswordSchema }) body: ChangePasswordInput,
  ) {
    return { data: await this.auth.changePassword(user, body) };
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(202)
  @RateLimit(CREDENTIAL_LIMIT)
  @ApiOperation({ summary: 'Gửi email đặt lại mật khẩu (luôn 202)' })
  async forgotPassword(@Body({ schema: forgotPasswordSchema }) body: ForgotPasswordInput) {
    await this.auth.forgotPassword(body.email);
    return {
      data: { message: 'Nếu email đã đăng ký, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.' },
    };
  }

  @Post('reset-password')
  @Public()
  @HttpCode(204)
  @RateLimit(CREDENTIAL_LIMIT)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng token một lần (thu hồi mọi phiên)' })
  async resetPassword(@Body({ schema: resetPasswordSchema }) body: ResetPasswordInput) {
    await this.auth.resetPassword(body);
  }
}

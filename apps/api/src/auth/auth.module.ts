import { Global, Module } from '@nestjs/common';
import { AuthStateService } from './auth-state.service.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { ConsoleMailService, MailService } from './mail/mail.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { TokenService } from './token.service.js';

/** Global: guard toàn cục (JwtAuthGuard) và module users/roles dùng AuthStateService, AuthService. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthRepository,
    AuthService,
    AuthStateService,
    LoginThrottleService,
    TokenService,
    RateLimitGuard,
    { provide: MailService, useClass: ConsoleMailService },
  ],
  exports: [AuthService, AuthStateService, AuthRepository, TokenService, MailService],
})
export class AuthModule {}

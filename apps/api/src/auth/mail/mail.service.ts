import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Cổng gửi email (ASSUMPTIONS Q-5). Đổi kênh gửi chỉ cần provider khác cho token `MailService`.
 */
export abstract class MailService {
  abstract send(message: MailMessage): Promise<void>;
}

/**
 * Kênh `console`: development/test ghi nội dung email ra log để lấy liên kết đặt lại mật khẩu.
 * Production KHÔNG ghi nội dung (liên kết là bí mật), chỉ cảnh báo chưa cấu hình kênh gửi thật.
 * Test đọc thư đã gửi qua `outbox`.
 */
@Injectable()
export class ConsoleMailService extends MailService {
  private readonly logger = new Logger('Mail');
  private readonly isProd: boolean;
  /** Thư gần nhất (giới hạn 50) – chỉ phục vụ kiểm thử, không lưu ở production. */
  readonly outbox: MailMessage[] = [];

  constructor(config: ConfigService<AppEnv, true>) {
    super();
    this.isProd = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  send(message: MailMessage): Promise<void> {
    if (this.isProd) {
      this.logger.warn(
        `MAIL_TRANSPORT=console: chưa gửi được email "${message.subject}" (chưa cấu hình kênh gửi thật)`,
      );
      return Promise.resolve();
    }
    this.outbox.push(message);
    if (this.outbox.length > 50) this.outbox.shift();
    this.logger.log(`[DEV] Email tới ${message.to} – ${message.subject}\n${message.text}`);
    return Promise.resolve();
  }
}

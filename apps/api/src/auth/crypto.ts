import { createHash, randomBytes } from 'node:crypto';

/** Token ngẫu nhiên 32 byte, base64url (43 ký tự) – refresh token, token đặt lại mật khẩu. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Chỉ lưu SHA-256 của token trong DB (lộ DB không dùng lại được token). */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

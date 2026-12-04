import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorDetail, ErrorCode } from '@yduoc/shared';

/** Lỗi nghiệp vụ có mã chuẩn (API_DOCUMENTATION §3). */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    message: string,
    readonly details?: ApiErrorDetail[],
    /** Header `Retry-After` (giây) cho lỗi 429. */
    readonly retryAfterSeconds?: number,
  ) {
    super({ code, message, details }, status);
  }
}

export const Errors = {
  validation: (details: ApiErrorDetail[], message = 'Dữ liệu không hợp lệ') =>
    new AppException('VALIDATION_ERROR', HttpStatus.BAD_REQUEST, message, details),
  badRequest: (message: string) => new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, message),
  unauthenticated: (message = 'Bạn cần đăng nhập') =>
    new AppException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, message),
  forbidden: (message = 'Bạn không có quyền thực hiện thao tác này') =>
    new AppException('FORBIDDEN', HttpStatus.FORBIDDEN, message),
  notFound: (what = 'Dữ liệu') =>
    new AppException('NOT_FOUND', HttpStatus.NOT_FOUND, `${what} không tồn tại`),
  conflict: (message: string, details?: ApiErrorDetail[]) =>
    new AppException('CONFLICT', HttpStatus.CONFLICT, message, details),
  referenceConflict: (message: string) =>
    new AppException('REFERENCE_CONFLICT', HttpStatus.CONFLICT, message),
  invalidTransition: (message: string) =>
    new AppException('INVALID_STATE_TRANSITION', HttpStatus.CONFLICT, message),
  invalidCredentials: () =>
    new AppException(
      'INVALID_CREDENTIALS',
      HttpStatus.UNAUTHORIZED,
      'Email hoặc mật khẩu không đúng',
    ),
  refreshInvalid: () =>
    new AppException(
      'REFRESH_TOKEN_INVALID',
      HttpStatus.UNAUTHORIZED,
      'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
    ),
  accountLocked: () =>
    new AppException(
      'ACCOUNT_LOCKED',
      HttpStatus.FORBIDDEN,
      'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
    ),
  privilegeEscalation: (message: string) =>
    new AppException('PRIVILEGE_ESCALATION', HttpStatus.FORBIDDEN, message),
  tooManyLoginAttempts: (retryAfterSeconds: number) =>
    new AppException(
      'TOO_MANY_LOGIN_ATTEMPTS',
      HttpStatus.TOO_MANY_REQUESTS,
      'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.',
      undefined,
      retryAfterSeconds,
    ),
  rateLimited: (retryAfterSeconds: number) =>
    new AppException(
      'RATE_LIMITED',
      HttpStatus.TOO_MANY_REQUESTS,
      'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
      undefined,
      retryAfterSeconds,
    ),
  payloadTooLarge: (message: string) =>
    new AppException('PAYLOAD_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, message),
  unsupportedMedia: (message: string) =>
    new AppException('UNSUPPORTED_MEDIA_TYPE', HttpStatus.UNSUPPORTED_MEDIA_TYPE, message),
  unavailable: (message: string) =>
    new AppException('SERVICE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE, message),
};

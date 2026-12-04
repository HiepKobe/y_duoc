import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorDetail, ErrorCode } from '@yduoc/shared';

/** Lỗi nghiệp vụ có mã chuẩn (API_DOCUMENTATION §3). */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    message: string,
    readonly details?: ApiErrorDetail[],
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
  publishedEditRequiresReview: () =>
    new AppException(
      'PUBLISHED_EDIT_REQUIRES_REVIEW',
      HttpStatus.CONFLICT,
      'Nội dung đã xuất bản chỉ được sửa qua quy trình duyệt (bản sửa đổi). Hãy ẩn nội dung trước nếu cần sửa ngay.',
    ),
  payloadTooLarge: (message: string) =>
    new AppException('PAYLOAD_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, message),
  unsupportedMedia: (message: string) =>
    new AppException('UNSUPPORTED_MEDIA_TYPE', HttpStatus.UNSUPPORTED_MEDIA_TYPE, message),
  unavailable: (message: string) =>
    new AppException('SERVICE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE, message),
};

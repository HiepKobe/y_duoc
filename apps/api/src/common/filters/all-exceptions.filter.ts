import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ApiErrorBody, ApiErrorDetail, ErrorCode } from '@yduoc/shared';
import type { Request, Response } from 'express';
import { AppException } from '../errors/app-exception.js';
import { fieldFromConstraint, findPgError } from '../errors/pg-error.js';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const DEFAULT_MESSAGES: Partial<Record<ErrorCode, string>> = {
  BAD_REQUEST: 'Yêu cầu không hợp lệ',
  NOT_FOUND: 'Không tìm thấy tài nguyên',
  PAYLOAD_TOO_LARGE: 'Dữ liệu gửi lên quá lớn',
  RATE_LIMITED: 'Bạn thao tác quá nhanh, vui lòng thử lại sau',
  INTERNAL_ERROR: 'Đã có lỗi xảy ra, vui lòng thử lại sau',
};

/** Chuẩn hóa mọi lỗi về `{ error: { code, message, details, requestId } }`. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const { status, body } = this.toBody(exception);
    body.error.requestId = typeof req.id === 'string' ? req.id : undefined;

    if (status >= 500) {
      this.logger.error({ err: exception, requestId: body.error.requestId }, 'Unhandled error');
    }
    if (res.headersSent) return;
    if (exception instanceof AppException && exception.retryAfterSeconds) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(exception.retryAfterSeconds))));
    }
    res.status(status).json(body);
  }

  private toBody(exception: unknown): { status: number; body: ApiErrorBody } {
    if (exception instanceof AppException) {
      return this.make(exception.getStatus(), exception.code, exception.message, exception.details);
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');
      const response = exception.getResponse();
      let message = DEFAULT_MESSAGES[code] ?? exception.message;
      if (status === 404) message = DEFAULT_MESSAGES.NOT_FOUND ?? message;
      else if (status === 413) message = DEFAULT_MESSAGES.PAYLOAD_TOO_LARGE ?? message;
      else if (typeof response === 'object' && 'message' in response) {
        const m = response.message;
        if (typeof m === 'string') message = m;
        else if (Array.isArray(m) && typeof m[0] === 'string') message = m.join('; ');
      }
      return this.make(status, code, message);
    }

    const pg = findPgError(exception);
    if (pg) {
      const field = fieldFromConstraint(pg.constraint, pg.table);
      const details: ApiErrorDetail[] | undefined = field
        ? [{ field, code: pg.code, message: pg.detail ?? '' }]
        : undefined;
      switch (pg.code) {
        case '23505':
          return this.make(
            HttpStatus.CONFLICT,
            'CONFLICT',
            'Dữ liệu bị trùng với bản ghi đã có',
            details,
          );
        case '23503':
          return this.make(
            HttpStatus.CONFLICT,
            'REFERENCE_CONFLICT',
            'Dữ liệu đang được tham chiếu hoặc tham chiếu tới bản ghi không tồn tại',
            details,
          );
        case '23514':
          return this.make(
            HttpStatus.BAD_REQUEST,
            'VALIDATION_ERROR',
            'Dữ liệu vi phạm ràng buộc',
            details,
          );
        case '22P02':
        case '22007':
        case '22008':
          return this.make(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Giá trị không đúng định dạng');
        case '57014':
          return this.make(
            HttpStatus.SERVICE_UNAVAILABLE,
            'SERVICE_UNAVAILABLE',
            'Truy vấn quá thời gian cho phép',
          );
      }
    }

    return this.make(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'INTERNAL_ERROR',
      DEFAULT_MESSAGES.INTERNAL_ERROR ?? '',
    );
  }

  private make(status: number, code: ErrorCode, message: string, details?: ApiErrorDetail[]) {
    const body: ApiErrorBody = { error: { code, message } };
    if (details?.length) body.error.details = details;
    return { status, body };
  }
}

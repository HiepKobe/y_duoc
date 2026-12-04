import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { ApiErrorDetail } from '@yduoc/shared';
import { Errors } from '../errors/app-exception.js';

/** Pipe validate toàn cục (Standard Schema/Zod) – lỗi theo format chuẩn VALIDATION_ERROR. */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    transform: true,
    exceptionFactory: (issues) => {
      const details: ApiErrorDetail[] = issues.slice(0, 50).map((issue) => {
        const path = (issue.path ?? [])
          .map((s) =>
            typeof s === 'object' && s !== null && 'key' in s ? String(s.key) : String(s),
          )
          .join('.');
        const code = (issue as { code?: unknown }).code;
        return {
          ...(path ? { field: path } : {}),
          code: typeof code === 'string' ? code : 'invalid',
          message: issue.message,
        };
      });
      return Errors.validation(details);
    },
  });
}

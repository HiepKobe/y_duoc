import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { isRedirect } from '../content/public-redirect.js';

/** Khi handler trả `{ data: { redirectTo } }` → thêm header X-Redirect: 301 cho web. */
@Injectable()
export class RedirectHintInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((body: unknown) => {
        if (body && typeof body === 'object' && 'data' in body && isRedirect(body.data)) {
          context.switchToHttp().getResponse<Response>().setHeader('X-Redirect', '301');
        }
        return body;
      }),
    );
  }
}

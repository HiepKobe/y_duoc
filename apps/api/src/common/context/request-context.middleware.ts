import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { requestContext } from './request-context.js';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request & { id?: unknown }, _res: Response, next: NextFunction): void {
    const ua = req.headers['user-agent'];
    requestContext.run(
      {
        requestId: typeof req.id === 'string' ? req.id : undefined,
        ip: req.ip,
        userAgent: typeof ua === 'string' ? ua.slice(0, 255) : undefined,
      },
      () => next(),
    );
  }
}

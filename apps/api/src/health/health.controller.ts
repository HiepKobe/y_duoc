import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { HealthResponse, ReadinessResponse } from '@yduoc/shared';
import type { Response } from 'express';
import { Public } from '../common/decorators/auth.decorators.js';
import { HealthService } from './health.service.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness' })
  @ApiOkResponse({ description: 'API đang chạy.' })
  check(): HealthResponse {
    return this.healthService.check();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness (Postgres, Redis)' })
  @ApiOkResponse({ description: 'Sẵn sàng phục vụ.' })
  @ApiServiceUnavailableResponse({ description: 'Một phụ thuộc không truy cập được.' })
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessResponse> {
    const result = await this.healthService.ready();
    if (result.status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}

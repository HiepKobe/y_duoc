import { Test } from '@nestjs/testing';
import { isHealthResponse } from '@yduoc/shared';
import { DRIZZLE } from '../database/database.module.js';
import { REDIS } from '../redis/redis.module.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  const db = { execute: vi.fn() };
  const redis = { ping: vi.fn() };
  let controller: HealthController;
  const res = { status: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: DRIZZLE, useValue: db },
        { provide: REDIS, useValue: redis },
      ],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('liveness trả về payload hợp lệ', () => {
    const result = controller.check();
    expect(isHealthResponse(result)).toBe(true);
    expect(result.service).toBe('yduoc-api');
  });

  it('readiness ok khi DB và Redis đều up', async () => {
    db.execute.mockResolvedValue({});
    redis.ping.mockResolvedValue('PONG');
    const result = await controller.ready(res as never);
    expect(result.status).toBe('ok');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('readiness trả 503 khi Redis lỗi', async () => {
    db.execute.mockResolvedValue({});
    redis.ping.mockRejectedValue(new Error('ECONNREFUSED'));
    const result = await controller.ready(res as never);
    expect(result.status).toBe('error');
    expect(result.checks.redis?.status).toBe('down');
    expect(res.status).toHaveBeenCalledWith(503);
  });
});

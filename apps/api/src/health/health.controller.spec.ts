import { Test } from '@nestjs/testing';
import { isHealthResponse } from '@yduoc/shared';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('trả về payload health hợp lệ', () => {
    const result = controller.check();
    expect(isHealthResponse(result)).toBe(true);
    expect(result.service).toBe('yduoc-api');
  });
});

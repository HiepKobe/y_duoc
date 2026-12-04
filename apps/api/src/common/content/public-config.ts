import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.js';

@Injectable()
export class PublicConfig {
  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  /** HIDE_SAMPLE_DATA=true: ẩn hoàn toàn dữ liệu mẫu khỏi public (DATABASE_DESIGN §7). */
  get hideSample(): boolean {
    return this.config.get('HIDE_SAMPLE_DATA', { infer: true });
  }
}

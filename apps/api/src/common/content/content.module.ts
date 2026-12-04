import { Global, Module } from '@nestjs/common';
import { PublicConfig } from './public-config.js';
import { SlugRedirectService } from './slug-redirect.service.js';

@Global()
@Module({
  providers: [SlugRedirectService, PublicConfig],
  exports: [SlugRedirectService, PublicConfig],
})
export class ContentModule {}

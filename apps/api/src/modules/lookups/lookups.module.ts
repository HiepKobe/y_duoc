import { Module } from '@nestjs/common';
import { LookupsAdminController, LookupsPublicController } from './lookups.controller.js';
import { LookupsRepository } from './lookups.repository.js';
import { LookupsService } from './lookups.service.js';

@Module({
  controllers: [LookupsPublicController, LookupsAdminController],
  providers: [LookupsRepository, LookupsService],
})
export class LookupsModule {}

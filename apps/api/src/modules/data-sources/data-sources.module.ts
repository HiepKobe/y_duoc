import { Module } from '@nestjs/common';
import { DataSourcesController } from './data-sources.controller.js';
import { DataSourcesRepository } from './data-sources.repository.js';
import { DataSourcesService } from './data-sources.service.js';

@Module({
  controllers: [DataSourcesController],
  providers: [DataSourcesRepository, DataSourcesService],
  exports: [DataSourcesRepository],
})
export class DataSourcesModule {}

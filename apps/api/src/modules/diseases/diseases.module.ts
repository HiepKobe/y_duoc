import { Module } from '@nestjs/common';
import { ProductsCoreModule } from '../products/products-core.module.js';
import { DiseasesAdminController, DiseasesPublicController } from './diseases.controller.js';
import { DiseasesRepository } from './diseases.repository.js';
import { DiseasesService } from './diseases.service.js';

@Module({
  imports: [ProductsCoreModule],
  controllers: [DiseasesPublicController, DiseasesAdminController],
  providers: [DiseasesRepository, DiseasesService],
})
export class DiseasesModule {}

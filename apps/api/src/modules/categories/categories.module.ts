import { Module } from '@nestjs/common';
import { ProductsCoreModule } from '../products/products-core.module.js';
import { CategoriesAdminController, CategoriesPublicController } from './categories.controller.js';
import { CategoriesRepository } from './categories.repository.js';
import { CategoriesService } from './categories.service.js';

@Module({
  imports: [ProductsCoreModule],
  controllers: [CategoriesPublicController, CategoriesAdminController],
  providers: [CategoriesRepository, CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}

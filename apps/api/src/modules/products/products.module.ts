import { Module } from '@nestjs/common';
import { ProductsAdminController, ProductsPublicController } from './products.controller.js';
import { ProductsCoreModule } from './products-core.module.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';

@Module({
  imports: [ProductsCoreModule],
  controllers: [ProductsPublicController, ProductsAdminController],
  providers: [ProductsRepository, ProductsService],
})
export class ProductsModule {}

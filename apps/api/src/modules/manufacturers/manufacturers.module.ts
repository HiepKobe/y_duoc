import { Module } from '@nestjs/common';
import { ProductsCoreModule } from '../products/products-core.module.js';
import {
  ManufacturersAdminController,
  ManufacturersPublicController,
} from './manufacturers.controller.js';
import { ManufacturersRepository } from './manufacturers.repository.js';
import { ManufacturersService } from './manufacturers.service.js';

@Module({
  imports: [ProductsCoreModule],
  controllers: [ManufacturersPublicController, ManufacturersAdminController],
  providers: [ManufacturersRepository, ManufacturersService],
})
export class ManufacturersModule {}

import { Module } from '@nestjs/common';
import { ProductsCoreModule } from '../products/products-core.module.js';
import {
  IngredientsAdminController,
  IngredientsPublicController,
} from './ingredients.controller.js';
import { IngredientsRepository } from './ingredients.repository.js';
import { IngredientsService } from './ingredients.service.js';

@Module({
  imports: [ProductsCoreModule],
  controllers: [IngredientsPublicController, IngredientsAdminController],
  providers: [IngredientsRepository, IngredientsService],
})
export class IngredientsModule {}

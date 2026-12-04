import { Module } from '@nestjs/common';
import { ArticlesModule } from '../articles/articles.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { ProductsCoreModule } from '../products/products-core.module.js';
import { HomeController } from './home.controller.js';
import { HomeService } from './home.service.js';

@Module({
  imports: [ProductsCoreModule, CategoriesModule, ArticlesModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}

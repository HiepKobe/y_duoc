import { Module } from '@nestjs/common';
import { ArticleCategoriesService } from './article-categories.service.js';
import {
  ArticleCategoriesAdminController,
  ArticlesAdminController,
  ArticlesPublicController,
} from './articles.controller.js';
import { ArticlesRepository } from './articles.repository.js';
import { ArticlesService } from './articles.service.js';

@Module({
  controllers: [
    ArticlesPublicController,
    ArticlesAdminController,
    ArticleCategoriesAdminController,
  ],
  providers: [ArticlesRepository, ArticlesService, ArticleCategoriesService],
  exports: [ArticlesService],
})
export class ArticlesModule {}

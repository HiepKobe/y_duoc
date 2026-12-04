import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminContentListQuerySchema,
  createArticleCategorySchema,
  createArticleSchema,
  publicArticleListQuerySchema,
  slugSchema,
  updateArticleCategorySchema,
  updateArticleSchema,
  uuidSchema,
  type AdminContentListQuery,
  type CreateArticleCategoryInput,
  type CreateArticleInput,
  type PublicArticleListQuery,
  type UpdateArticleCategoryInput,
  type UpdateArticleInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { editResponse } from '../reviews/edit-response.js';
import { ArticleCategoriesService } from './article-categories.service.js';
import { ArticlesService } from './articles.service.js';

const id = () => Param('id', { schema: uuidSchema });

@ApiTags('public / articles')
@Controller()
export class ArticlesPublicController {
  constructor(
    private readonly service: ArticlesService,
    private readonly categories: ArticleCategoriesService,
  ) {}

  @Get('article-categories')
  @Public()
  @ApiOperation({ summary: 'Chuyên mục bài viết (kèm số bài đã xuất bản)' })
  async categoryList() {
    return { data: await this.categories.publicList() };
  }

  @Get('articles')
  @Public()
  list(@Query({ schema: publicArticleListQuerySchema }) query: PublicArticleListQuery) {
    return this.service.publicList(query);
  }

  @Get('articles/:slug')
  @Public()
  @ApiOperation({ summary: 'Chi tiết bài viết (HTML đã sanitize, toc)' })
  async detail(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.publicDetail(slug) };
  }

  @Get('articles/:slug/related')
  @Public()
  async related(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.related(slug) };
  }
}

@ApiTags('admin / articles')
@Controller('admin/articles')
export class ArticlesAdminController {
  constructor(private readonly service: ArticlesService) {}

  @Get()
  @RequirePermissions('article:read')
  list(@Query({ schema: adminContentListQuerySchema }) query: AdminContentListQuery) {
    return this.service.adminList(query);
  }

  @Get(':id')
  @RequirePermissions('article:read')
  async get(@id() articleId: string) {
    return { data: await this.service.adminDetail(articleId) };
  }

  @Post()
  @RequirePermissions('article:create')
  async create(@Body({ schema: createArticleSchema }) body: CreateArticleInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('article:update')
  async update(
    @id() articleId: string,
    @Body({ schema: updateArticleSchema }) body: UpdateArticleInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.update(articleId, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('article:delete')
  async remove(@id() articleId: string): Promise<void> {
    await this.service.remove(articleId);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('article:submit')
  @ApiOperation({ summary: 'Gửi duyệt (DRAFT/REJECTED → PENDING_REVIEW)' })
  async submit(@id() articleId: string) {
    return { data: await this.service.submit(articleId) };
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('article:submit')
  @ApiOperation({ summary: 'Người gửi rút lại yêu cầu duyệt' })
  async withdraw(@id() articleId: string) {
    return { data: await this.service.withdraw(articleId) };
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions('article:delete')
  async restore(@id() articleId: string) {
    return { data: await this.service.restore(articleId) };
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @RequirePermissions('article:publish')
  async unpublish(@id() articleId: string) {
    return { data: await this.service.unpublish(articleId) };
  }

  @Post(':id/republish')
  @HttpCode(200)
  @RequirePermissions('article:publish')
  async republish(@id() articleId: string) {
    return { data: await this.service.republish(articleId) };
  }
}

@ApiTags('admin / article-categories')
@Controller('admin/article-categories')
export class ArticleCategoriesAdminController {
  constructor(private readonly service: ArticleCategoriesService) {}

  @Get()
  @RequirePermissions('article_category:manage')
  async list() {
    return { data: await this.service.list() };
  }

  @Get(':id')
  @RequirePermissions('article_category:manage')
  async get(@id() categoryId: string) {
    return { data: await this.service.get(categoryId) };
  }

  @Post()
  @RequirePermissions('article_category:manage')
  async create(@Body({ schema: createArticleCategorySchema }) body: CreateArticleCategoryInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('article_category:manage')
  async update(
    @id() categoryId: string,
    @Body({ schema: updateArticleCategorySchema }) body: UpdateArticleCategoryInput,
  ) {
    return { data: await this.service.update(categoryId, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('article_category:manage')
  async remove(@id() categoryId: string): Promise<void> {
    await this.service.remove(categoryId);
  }
}

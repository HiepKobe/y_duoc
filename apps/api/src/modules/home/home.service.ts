import { Injectable } from '@nestjs/common';
import { CategoriesService } from '../categories/categories.service.js';
import { ArticlesService } from '../articles/articles.service.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';

const SECTION_SIZE = 8;

/** Dữ liệu trang chủ. Section không có dữ liệu → mảng rỗng (FE ẩn section). */
@Injectable()
export class HomeService {
  constructor(
    private readonly categories: CategoriesService,
    private readonly cards: ProductCardsRepository,
    private readonly articles: ArticlesService,
  ) {}

  async get() {
    const [tree, mostViewed, recentlyUpdated, latestArticles] = await Promise.all([
      this.categories.publicTree(),
      this.cards.list(undefined, '-views', SECTION_SIZE),
      this.cards.list(undefined, '-updatedAt', SECTION_SIZE),
      this.articles.latest(4),
    ]);
    return {
      featuredCategories: tree
        .filter((c) => c.productCount > 0)
        .map(({ children, ...c }) => ({ ...c, childCount: children.length })),
      mostViewedProducts: mostViewed,
      recentlyUpdatedProducts: recentlyUpdated,
      latestArticles,
    };
  }
}

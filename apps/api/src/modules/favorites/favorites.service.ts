import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { PaginationQuery } from '@yduoc/shared';
import { Errors } from '../../common/errors/app-exception.js';
import { favorites, products } from '../../database/schema/index.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';
import { FavoritesRepository } from './favorites.repository.js';

/** Giới hạn số sản phẩm yêu thích mỗi tài khoản (chống lạm dụng). */
export const MAX_FAVORITES = 500;

@Injectable()
export class FavoritesService {
  constructor(
    private readonly repo: FavoritesRepository,
    private readonly cards: ProductCardsRepository,
  ) {}

  /** Danh sách sản phẩm yêu thích còn hiển thị public (sản phẩm bị ẩn/xóa tự biến mất khỏi danh sách). */
  list(userId: string, query: PaginationQuery) {
    const mine = sql`EXISTS (SELECT 1 FROM ${favorites} WHERE ${favorites.productId} = ${products.id} AND ${favorites.userId} = ${userId})`;
    return this.cards.page(mine, 'name', query.page, query.pageSize);
  }

  ids(userId: string) {
    return this.repo.productIds(userId);
  }

  async add(userId: string, productId: string): Promise<void> {
    const [visible] = await this.cards.list(eq(products.id, productId), 'name', 1);
    if (!visible) throw Errors.notFound('Sản phẩm');
    if ((await this.repo.countFor(userId)) >= MAX_FAVORITES) {
      throw Errors.badRequest(`Tối đa ${MAX_FAVORITES} sản phẩm yêu thích`);
    }
    await this.repo.add(userId, productId);
  }

  remove(userId: string, productId: string): Promise<void> {
    return this.repo.remove(userId, productId);
  }
}

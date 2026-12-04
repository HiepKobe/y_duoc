import { Module } from '@nestjs/common';
import { ProductCardsRepository } from './product-cards.repository.js';
import { ProductSearchIndexer } from './product-search.indexer.js';

/** Thành phần sản phẩm dùng chung cho module khác (thẻ sản phẩm, chỉ mục tìm kiếm). */
@Module({
  providers: [ProductCardsRepository, ProductSearchIndexer],
  exports: [ProductCardsRepository, ProductSearchIndexer],
})
export class ProductsCoreModule {}

import { Injectable } from '@nestjs/common';
import { inArray, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../database/database.module.js';
import { products } from '../../database/schema/index.js';

/** Dựng lại product_search trong cùng transaction với thay đổi (DATABASE_DESIGN §4.4). */
@Injectable()
export class ProductSearchIndexer {
  async refresh(tx: DbExecutor, productId: string): Promise<void> {
    await tx.execute(sql`select refresh_product_search(${productId}::uuid)`);
  }

  async refreshMany(tx: DbExecutor, productIds: Iterable<string>): Promise<void> {
    const ids = [...new Set(productIds)];
    if (!ids.length) return;
    await tx.execute(
      sql`select refresh_product_search(${products.id}) from ${products} where ${inArray(products.id, ids)}`,
    );
  }
}

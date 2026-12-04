import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, isNull, like, ne, sql, type SQL } from 'drizzle-orm';
import { escapeLike } from '../../common/db/query.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { categories, productCategories, products } from '../../database/schema/index.js';

export type CategoryRow = typeof categories.$inferSelect;

@Injectable()
export class CategoriesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  findAll(db: DbExecutor = this.db): Promise<CategoryRow[]> {
    return db
      .select()
      .from(categories)
      .where(isNull(categories.deletedAt))
      .orderBy(asc(categories.depth), asc(categories.sortOrder), asc(categories.name));
  }

  async findById(id: string, db: DbExecutor = this.db): Promise<CategoryRow | undefined> {
    const [row] = await db
      .select()
      .from(categories)
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);
    return row;
  }

  async findBySlug(slug: string): Promise<CategoryRow | undefined> {
    const [row] = await this.db
      .select()
      .from(categories)
      .where(and(eq(categories.slug, slug), isNull(categories.deletedAt)))
      .limit(1);
    return row;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.slug, slug),
          isNull(categories.deletedAt),
          exceptId ? ne(categories.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: typeof categories.$inferInsert): Promise<CategoryRow> {
    const [row] = await db.insert(categories).values(values).returning();
    return row as CategoryRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof categories.$inferInsert>,
  ): Promise<CategoryRow> {
    const [row] = await db
      .update(categories)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning();
    return row as CategoryRow;
  }

  /** Độ sâu lớn nhất trong nhánh (gồm chính nó). */
  async subtreeMaxDepth(db: DbExecutor, path: string): Promise<number> {
    const [row] = await db
      .select({ max: sql<number>`max(${categories.depth})::int` })
      .from(categories)
      .where(and(like(categories.path, `${escapeLike(path)}%`), isNull(categories.deletedAt)));
    return row?.max ?? 0;
  }

  /** Di chuyển cả nhánh: thay tiền tố path và cộng độ sâu. */
  async moveSubtree(
    db: DbExecutor,
    oldPath: string,
    newPath: string,
    depthDelta: number,
  ): Promise<void> {
    await db
      .update(categories)
      .set({
        path: sql`${newPath} || substring(${categories.path} from ${oldPath.length + 1}::int)`,
        depth: sql`${categories.depth} + ${depthDelta}`,
      })
      .where(like(categories.path, `${escapeLike(oldPath)}%`));
  }

  async childCount(id: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(categories)
      .where(and(eq(categories.parentId, id), isNull(categories.deletedAt)));
    return row?.n ?? 0;
  }

  /** Số sản phẩm (chưa xóa) gắn trực tiếp vào danh mục. */
  async directProductCount(id: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(productCategories)
      .innerJoin(products, eq(products.id, productCategories.productId))
      .where(and(eq(productCategories.categoryId, id), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }

  /** Số sản phẩm gắn trực tiếp (admin) theo từng danh mục. */
  async directProductCounts(): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ categoryId: productCategories.categoryId, n: count() })
      .from(productCategories)
      .innerJoin(products, eq(products.id, productCategories.productId))
      .where(isNull(products.deletedAt))
      .groupBy(productCategories.categoryId);
    return new Map(rows.map((r) => [r.categoryId, r.n]));
  }

  /** Số sản phẩm public trong cả nhánh của mỗi danh mục. */
  async subtreePublicCounts(visibleProducts: SQL): Promise<Map<string, number>> {
    // visibleProducts tham chiếu bảng "products" (không alias).
    const rows = await this.db.execute<{ id: string; n: number }>(sql`
      SELECT c.id, count(DISTINCT ${products.id})::int AS n
      FROM categories c
      JOIN categories d ON d.path LIKE c.path || '%' AND d.deleted_at IS NULL
      JOIN product_categories pc ON pc.category_id = d.id
      JOIN ${products} ON ${products.id} = pc.product_id AND ${visibleProducts}
      WHERE c.deleted_at IS NULL
      GROUP BY c.id`);
    return new Map(rows.rows.map((r) => [r.id, r.n]));
  }

  /** id sản phẩm thuộc nhánh (để cập nhật product_search khi đổi tên). */
  async subtreeProductIds(db: DbExecutor, path: string): Promise<string[]> {
    const rows = await db
      .selectDistinct({ id: productCategories.productId })
      .from(productCategories)
      .innerJoin(categories, eq(categories.id, productCategories.categoryId))
      .where(like(categories.path, `${escapeLike(path)}%`));
    return rows.map((r) => r.id);
  }
}

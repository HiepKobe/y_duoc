import { Injectable } from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import { InjectDb, type Db } from '../../database/database.module.js';
import { favorites } from '../../database/schema/index.js';

@Injectable()
export class FavoritesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async productIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ productId: favorites.productId })
      .from(favorites)
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));
    return rows.map((r) => r.productId);
  }

  async add(userId: string, productId: string): Promise<void> {
    await this.db.insert(favorites).values({ userId, productId }).onConflictDoNothing();
  }

  async remove(userId: string, productId: string): Promise<void> {
    await this.db
      .delete(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.productId, productId)));
  }

  async countFor(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return row?.n ?? 0;
  }
}

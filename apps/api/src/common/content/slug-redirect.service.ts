import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { SlugEntity } from '@yduoc/shared';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { slugRedirects } from '../../database/schema/index.js';

/** Ghi và tra slug cũ để public trả redirect 301 (API_DOCUMENTATION §6). */
@Injectable()
export class SlugRedirectService {
  constructor(@InjectDb() private readonly db: Db) {}

  /**
   * Gọi khi đổi slug của bản ghi đã từng xuất bản.
   * Xóa redirect trùng slug mới (tránh vòng lặp) rồi ghi slug cũ.
   */
  async recordChange(
    tx: DbExecutor,
    entityType: SlugEntity,
    entityId: string,
    oldSlug: string,
    newSlug: string,
  ) {
    if (oldSlug === newSlug) return;
    await tx
      .delete(slugRedirects)
      .where(and(eq(slugRedirects.entityType, entityType), eq(slugRedirects.oldSlug, newSlug)));
    await tx
      .insert(slugRedirects)
      .values({ entityType, entityId, oldSlug })
      .onConflictDoUpdate({
        target: [slugRedirects.entityType, slugRedirects.oldSlug],
        set: { entityId },
      });
  }

  async findEntityId(entityType: SlugEntity, oldSlug: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ entityId: slugRedirects.entityId })
      .from(slugRedirects)
      .where(and(eq(slugRedirects.entityType, entityType), eq(slugRedirects.oldSlug, oldSlug)))
      .limit(1);
    return row?.entityId;
  }
}

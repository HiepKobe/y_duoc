import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, isNull, ne } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type CreateArticleCategoryInput,
  type UpdateArticleCategoryInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { PublicConfig } from '../../common/content/public-config.js';
import { publicVisible } from '../../common/db/query.js';
import { requestContext } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { articleCategories, articles } from '../../database/schema/index.js';

const RESOURCE = 'article_category';
export type ArticleCategoryRow = typeof articleCategories.$inferSelect;

@Injectable()
export class ArticleCategoriesService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly audit: AuditService,
    private readonly publicConfig: PublicConfig,
  ) {}

  list() {
    return this.db
      .select()
      .from(articleCategories)
      .where(isNull(articleCategories.deletedAt))
      .orderBy(asc(articleCategories.sortOrder), asc(articleCategories.name));
  }

  /** Chuyên mục public kèm số bài viết đã xuất bản. */
  async publicList() {
    const hideSample = this.publicConfig.hideSample;
    const [rows, counts] = await Promise.all([
      this.db
        .select({
          id: articleCategories.id,
          parentId: articleCategories.parentId,
          name: articleCategories.name,
          slug: articleCategories.slug,
          description: articleCategories.description,
          isSample: articleCategories.isSample,
        })
        .from(articleCategories)
        .where(
          and(
            isNull(articleCategories.deletedAt),
            eq(articleCategories.status, 'ACTIVE'),
            hideSample ? eq(articleCategories.isSample, false) : undefined,
          ),
        )
        .orderBy(asc(articleCategories.sortOrder), asc(articleCategories.name)),
      this.db
        .select({ categoryId: articles.categoryId, n: count() })
        .from(articles)
        .where(publicVisible(articles, hideSample))
        .groupBy(articles.categoryId),
    ]);
    const map = new Map(counts.map((c) => [c.categoryId, c.n]));
    return rows.map((r) => ({ ...r, articleCount: map.get(r.id) ?? 0 }));
  }

  async get(id: string): Promise<ArticleCategoryRow> {
    const [row] = await this.db
      .select()
      .from(articleCategories)
      .where(and(eq(articleCategories.id, id), isNull(articleCategories.deletedAt)))
      .limit(1);
    if (!row) throw Errors.notFound('Chuyên mục');
    return row;
  }

  private async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: articleCategories.id })
      .from(articleCategories)
      .where(
        and(
          eq(articleCategories.slug, slug),
          isNull(articleCategories.deletedAt),
          exceptId ? ne(articleCategories.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  /** Chuyên mục tối đa 2 cấp. */
  private async assertParent(parentId: string | null | undefined, selfId?: string): Promise<void> {
    if (!parentId) return;
    if (parentId === selfId) {
      throw Errors.validation([
        { field: 'parentId', code: 'cycle', message: 'Không thể chọn chính nó làm cha' },
      ]);
    }
    const parent = await this.get(parentId).catch(() => undefined);
    if (!parent)
      throw Errors.validation([
        { field: 'parentId', code: 'not_found', message: 'Chuyên mục cha không tồn tại' },
      ]);
    if (parent.parentId) {
      throw Errors.validation([
        { field: 'parentId', code: 'too_deep', message: 'Chuyên mục bài viết tối đa 2 cấp' },
      ]);
    }
  }

  async create(input: CreateArticleCategoryInput) {
    await this.assertParent(input.parentId);
    const exists = (s: string) => this.slugExists(s);
    let slug: string;
    if (input.slug) {
      await assertSlugAvailable(input.slug, exists);
      slug = input.slug;
    } else {
      slug = await uniqueSlug(input.name, exists, 170);
    }
    const actor = requestContext.actorId();
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(articleCategories)
        .values({
          parentId: input.parentId ?? null,
          name: input.name,
          slug,
          description: input.description ?? null,
          sortOrder: input.sortOrder ?? 0,
          status: input.status ?? 'ACTIVE',
          isSample: input.isSample ?? false,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning();
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE,
        resourceId: row?.id,
        after: row,
      });
      return row as ArticleCategoryRow;
    });
  }

  async update(id: string, input: UpdateArticleCategoryInput) {
    const current = await this.get(id);
    const name = input.name ?? current.name;
    if ((input.isSample ?? current.isSample) !== name.startsWith(SAMPLE_PREFIX)) {
      throw Errors.validation([
        {
          field: 'name',
          code: 'sample_prefix',
          message: 'Dữ liệu mẫu phải (và chỉ dữ liệu mẫu mới) có tiền tố [MẪU]',
        },
      ]);
    }
    if (input.parentId !== undefined && input.parentId !== current.parentId) {
      await this.assertParent(input.parentId, id);
      if (input.parentId) {
        const [child] = await this.db
          .select({ id: articleCategories.id })
          .from(articleCategories)
          .where(and(eq(articleCategories.parentId, id), isNull(articleCategories.deletedAt)))
          .limit(1);
        if (child) {
          throw Errors.validation([
            {
              field: 'parentId',
              code: 'too_deep',
              message: 'Chuyên mục đang có chuyên mục con, không thể làm chuyên mục cấp 2',
            },
          ]);
        }
      }
    }
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.slugExists(s, id));
    }
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(articleCategories)
        .set({ ...input, updatedBy: requestContext.actorId(), updatedAt: new Date() })
        .where(eq(articleCategories.id, id))
        .returning();
      const updated = row as ArticleCategoryRow;
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, updated),
      });
      return updated;
    });
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    const [[children], [used]] = await Promise.all([
      this.db
        .select({ n: count() })
        .from(articleCategories)
        .where(and(eq(articleCategories.parentId, id), isNull(articleCategories.deletedAt))),
      this.db
        .select({ n: count() })
        .from(articles)
        .where(and(eq(articles.categoryId, id), isNull(articles.deletedAt))),
    ]);
    if ((children?.n ?? 0) > 0) throw Errors.referenceConflict('Chuyên mục còn chuyên mục con');
    if ((used?.n ?? 0) > 0) throw Errors.referenceConflict(`Chuyên mục còn ${used?.n} bài viết`);
    await this.db.transaction(async (tx) => {
      await tx
        .update(articleCategories)
        .set({ deletedAt: new Date() })
        .where(eq(articleCategories.id, id));
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
  }
}

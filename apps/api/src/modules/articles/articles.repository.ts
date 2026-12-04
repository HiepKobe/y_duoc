import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, ne, type SQL } from 'drizzle-orm';
import type { AdminContentListQuery } from '@yduoc/shared';
import { compact, deletedFilter, normContains } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { articleCategories, articles, mediaFiles, users } from '../../database/schema/index.js';

export type ArticleRow = typeof articles.$inferSelect;

const ADMIN_SORT: Record<AdminContentListQuery['sort'], SQL> = {
  '-updatedAt': desc(articles.updatedAt),
  updatedAt: asc(articles.updatedAt),
  name: asc(articles.title),
  '-name': desc(articles.title),
  '-createdAt': desc(articles.createdAt),
};

@Injectable()
export class ArticlesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async adminList(query: AdminContentListQuery) {
    const where = and(
      ...compact<SQL>([
        deletedFilter(articles, query.includeDeleted),
        normContains(articles.titleNorm, query.q),
        query.status ? eq(articles.status, query.status) : undefined,
        query.verificationStatus
          ? eq(articles.verificationStatus, query.verificationStatus)
          : undefined,
        query.isSample !== undefined ? eq(articles.isSample, query.isSample) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: articles.id,
          title: articles.title,
          slug: articles.slug,
          status: articles.status,
          verificationStatus: articles.verificationStatus,
          isSample: articles.isSample,
          categoryName: articleCategories.name,
          publishedAt: articles.publishedAt,
          updatedAt: articles.updatedAt,
          deletedAt: articles.deletedAt,
        })
        .from(articles)
        .leftJoin(articleCategories, eq(articleCategories.id, articles.categoryId))
        .where(where)
        .orderBy(ADMIN_SORT[query.sort], asc(articles.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(articles).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  /** Danh sách public (thẻ bài viết). */
  async publicList(where: SQL, sort: '-publishedAt' | '-views', limit: number, offset: number) {
    const order =
      sort === '-views'
        ? [desc(articles.viewCount), desc(articles.publishedAt)]
        : [desc(articles.publishedAt)];
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: articles.id,
          slug: articles.slug,
          title: articles.title,
          excerpt: articles.excerpt,
          isSample: articles.isSample,
          publishedAt: articles.publishedAt,
          updatedAt: articles.updatedAt,
          category: { slug: articleCategories.slug, name: articleCategories.name },
          cover: mediaFiles,
        })
        .from(articles)
        .innerJoin(articleCategories, eq(articleCategories.id, articles.categoryId))
        .leftJoin(mediaFiles, eq(mediaFiles.id, articles.coverMediaId))
        .where(where)
        .orderBy(...order, asc(articles.id))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ value: count() })
        .from(articles)
        .innerJoin(articleCategories, eq(articleCategories.id, articles.categoryId))
        .where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, opts: { includeDeleted?: boolean } = {}, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(articles)
      .where(and(eq(articles.id, id), opts.includeDeleted ? undefined : isNull(articles.deletedAt)))
      .limit(1);
    return row;
  }

  async findPublic(where: SQL) {
    const [row] = await this.db
      .select({
        article: articles,
        category: {
          id: articleCategories.id,
          slug: articleCategories.slug,
          name: articleCategories.name,
        },
        authorName: users.fullName,
      })
      .from(articles)
      .innerJoin(articleCategories, eq(articleCategories.id, articles.categoryId))
      .leftJoin(users, eq(users.id, articles.authorId))
      .where(where)
      .limit(1);
    return row;
  }

  async media(id: string | null) {
    if (!id) return undefined;
    const [row] = await this.db.select().from(mediaFiles).where(eq(mediaFiles.id, id)).limit(1);
    return row;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: articles.id })
      .from(articles)
      .where(
        and(
          eq(articles.slug, slug),
          isNull(articles.deletedAt),
          exceptId ? ne(articles.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: typeof articles.$inferInsert): Promise<ArticleRow> {
    const [row] = await db.insert(articles).values(values).returning();
    return row as ArticleRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof articles.$inferInsert>,
  ): Promise<ArticleRow> {
    const [row] = await db
      .update(articles)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning();
    return row as ArticleRow;
  }
}

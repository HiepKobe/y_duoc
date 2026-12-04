import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, isNull, ne } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type AdminContentListQuery,
  type CreateArticleInput,
  type PublicArticleListQuery,
  type UpdateArticleInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { assertCanRepublish, assertCanUnpublish } from '../../common/content/content-status.js';
import { PublicConfig } from '../../common/content/public-config.js';
import { SlugRedirectService } from '../../common/content/slug-redirect.service.js';
import { requestContext } from '../../common/context/request-context.js';
import { lockRow, publicVisible } from '../../common/db/query.js';
import { Errors } from '../../common/errors/app-exception.js';
import { pageOffset, toPage } from '../../common/http/pagination.js';
import { buildToc, sanitizeRichText } from '../../common/utils/html.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
import { articleCategories, articles, mediaFiles } from '../../database/schema/index.js';
import { StorageService } from '../../storage/storage.service.js';
import { ContentWorkflowService, type EditResult } from '../reviews/content-workflow.service.js';
import type { RevisionOp, WorkflowAdapter } from '../reviews/workflow.types.js';
import { ArticleCategoriesService } from './article-categories.service.js';
import { ArticlesRepository, type ArticleRow } from './articles.repository.js';

const RESOURCE = 'article';
const ENTITY = 'ARTICLE';

@Injectable()
export class ArticlesService implements OnModuleInit {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: ArticlesRepository,
    private readonly categories: ArticleCategoriesService,
    private readonly audit: AuditService,
    private readonly redirects: SlugRedirectService,
    private readonly storage: StorageService,
    private readonly publicConfig: PublicConfig,
    private readonly workflow: ContentWorkflowService,
  ) {}

  onModuleInit(): void {
    this.workflow.register(this.workflowAdapter());
  }

  /* ================= Admin ================= */

  async adminList(query: AdminContentListQuery) {
    const { rows, total } = await this.repo.adminList(query);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async get(id: string, includeDeleted = false): Promise<ArticleRow> {
    const row = await this.repo.findById(id, { includeDeleted });
    if (!row) throw Errors.notFound('Bài viết');
    return row;
  }

  /** Sanitize HTML và sinh mục lục; HTML rỗng sau sanitize → lỗi. */
  private prepareContent(html: string) {
    const { html: content, toc } = buildToc(sanitizeRichText(html));
    if (!content)
      throw Errors.validation([
        { field: 'contentHtml', code: 'empty', message: 'Nội dung trống sau khi làm sạch HTML' },
      ]);
    return { contentHtml: content, toc };
  }

  private async assertRefs(input: UpdateArticleInput): Promise<void> {
    if (input.categoryId) {
      await this.categories.get(input.categoryId).catch(() => {
        throw Errors.validation([
          { field: 'categoryId', code: 'not_found', message: 'Chuyên mục không tồn tại' },
        ]);
      });
    }
    for (const field of ['coverMediaId', 'ogImageMediaId'] as const) {
      const mediaId = input[field];
      if (mediaId) {
        const media = await this.repo.media(mediaId);
        if (!media || media.deletedAt) {
          throw Errors.validation([{ field, code: 'not_found', message: 'Ảnh không tồn tại' }]);
        }
      }
    }
  }

  async create(input: CreateArticleInput) {
    await this.assertRefs(input);
    const exists = (s: string) => this.repo.slugExists(s);
    let slug: string;
    if (input.slug) {
      await assertSlugAvailable(input.slug, exists);
      slug = input.slug;
    } else {
      slug = await uniqueSlug(input.title, exists, 260);
    }
    const actor = requestContext.actorId();
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        categoryId: input.categoryId,
        title: input.title,
        slug,
        excerpt: input.excerpt ?? null,
        ...this.prepareContent(input.contentHtml),
        coverMediaId: input.coverMediaId ?? null,
        ogImageMediaId: input.ogImageMediaId ?? null,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        isSample: input.isSample ?? false,
        status: 'DRAFT',
        authorId: actor,
        createdBy: actor,
        updatedBy: actor,
      });
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE,
        resourceId: row.id,
        after: row,
      });
      return row;
    });
  }

  async update(id: string, input: UpdateArticleInput): Promise<EditResult<ArticleRow>> {
    const current = await this.get(id);
    const mode = await this.workflow.editMode(ENTITY, id, current.status);
    const title = input.title ?? current.title;
    if ((input.isSample ?? current.isSample) !== title.startsWith(SAMPLE_PREFIX)) {
      throw Errors.validation([
        {
          field: 'title',
          code: 'sample_prefix',
          message: 'Dữ liệu mẫu phải (và chỉ dữ liệu mẫu mới) có tiền tố [MẪU]',
        },
      ]);
    }
    await this.assertRefs(input);
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.repo.slugExists(s, id));
    }
    // Kiểm tra nội dung rỗng ngay (trước khi lưu thành revision).
    if (input.contentHtml !== undefined) this.prepareContent(input.contentHtml);
    if (mode === 'revision') {
      return this.workflow.proposeEdit(ENTITY, id, { kind: 'update', payload: input });
    }
    const row = await this.db.transaction(async (tx) => {
      const updated = await this.writeUpdate(
        tx,
        current,
        input,
        ContentWorkflowService.statusAfterDirectEdit(current.status),
      );
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, updated),
      });
      return updated;
    });
    return { kind: 'applied', data: row };
  }

  /** Ghi thay đổi (dùng chung cho sửa trực tiếp và áp dụng revision khi duyệt). */
  private async writeUpdate(
    tx: Tx,
    current: ArticleRow,
    input: UpdateArticleInput,
    status?: ArticleRow['status'],
  ): Promise<ArticleRow> {
    const { contentHtml, ...rest } = input;
    const row = await this.repo.update(tx, current.id, {
      ...rest,
      ...(contentHtml !== undefined ? this.prepareContent(contentHtml) : {}),
      ...(status && { status }),
      verificationStatus: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
      updatedBy: requestContext.actorId(),
    });
    if (row.slug !== current.slug && current.publishedAt) {
      await this.redirects.recordChange(tx, 'ARTICLE', current.id, current.slug, row.slug);
    }
    return row;
  }

  submit(id: string) {
    return this.workflow.submit(ENTITY, id);
  }

  withdraw(id: string) {
    return this.workflow.withdraw(ENTITY, id);
  }

  async adminDetail(id: string) {
    const row = await this.get(id);
    return { ...row, pendingRevision: await this.workflow.pendingOf(ENTITY, id) };
  }

  private workflowAdapter(): WorkflowAdapter {
    const load = async (tx: Tx, id: string) => {
      await lockRow(tx, articles, id);
      return this.repo.findById(id, { includeDeleted: true }, tx);
    };
    return {
      entityType: ENTITY,
      resource: RESOURCE,
      label: 'Bài viết',
      lockState: async (tx, id) => {
        const row = await load(tx, id);
        return (
          row && {
            id: row.id,
            status: row.status,
            publishedAt: row.publishedAt,
            deletedAt: row.deletedAt,
            title: row.title,
            // Bài viết kiến thức: nguồn nằm trong nội dung / tài liệu tham khảo; DB chỉ yêu cầu người duyệt.
            hasSource: true,
          }
        );
      },
      snapshot: async (tx, id) => ({ ...(await load(tx, id)) }),
      validateForSubmit: async (tx, id) => {
        const row = await load(tx, id);
        return row?.excerpt
          ? []
          : [
              {
                field: 'excerpt',
                code: 'required',
                message: 'Cần đoạn tóm tắt trước khi gửi duyệt',
              },
            ];
      },
      applyOp: async (tx, id, op: RevisionOp) => {
        if (op.kind !== 'update') throw new Error(`Thao tác không hỗ trợ: ${op.kind}`);
        const current = await load(tx, id);
        if (!current) throw Errors.notFound('Bài viết');
        await this.writeUpdate(tx, current, op.payload as UpdateArticleInput);
      },
      setStatus: async (tx, id, status) => {
        await this.repo.update(tx, id, { status });
      },
      publish: async (tx, id, p) => {
        await this.repo.update(tx, id, {
          status: p.status,
          publishedAt: p.publishedAt,
          verificationStatus: p.verificationStatus,
          verifiedBy: p.verifiedBy,
          verifiedAt: p.verifiedAt,
        });
      },
    };
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    await this.db.transaction(async (tx) => {
      await this.repo.update(tx, id, {
        deletedAt: new Date(),
        updatedBy: requestContext.actorId(),
      });
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
  }

  async restore(id: string) {
    const current = await this.get(id, true);
    if (!current.deletedAt) throw Errors.invalidTransition('Bài viết chưa bị xóa');
    if (await this.repo.slugExists(current.slug, id)) {
      throw Errors.conflict('Slug đã được bài viết khác sử dụng; đổi slug trước khi khôi phục');
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, { deletedAt: null });
      await this.audit.record(tx, { action: 'RESTORE', resourceType: RESOURCE, resourceId: id });
      return row;
    });
  }

  async unpublish(id: string) {
    const current = await this.get(id);
    assertCanUnpublish(current.status);
    return this.setStatus(current, 'ARCHIVED', 'UNPUBLISH');
  }

  async republish(id: string) {
    const current = await this.get(id);
    assertCanRepublish(current.status, current.publishedAt);
    return this.setStatus(current, 'PUBLISHED', 'PUBLISH');
  }

  private setStatus(current: ArticleRow, status: ArticleRow['status'], action: string) {
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, current.id, {
        status,
        updatedBy: requestContext.actorId(),
      });
      await this.audit.record(tx, {
        action,
        resourceType: RESOURCE,
        resourceId: current.id,
        before: { status: current.status },
        after: { status },
      });
      return row;
    });
  }

  /* ================= Public ================= */

  private visible() {
    return and(
      publicVisible(articles, this.publicConfig.hideSample),
      eq(articleCategories.status, 'ACTIVE'),
      isNull(articleCategories.deletedAt),
    );
  }

  private image(media: typeof mediaFiles.$inferSelect | null | undefined) {
    if (!media || media.deletedAt) return null;
    return {
      url: this.storage.getPublicUrl(media.storageKey),
      width: media.width,
      height: media.height,
      alt: null,
      variants: Object.fromEntries(
        Object.entries(media.variants).map(([name, v]) => [name, this.storage.getPublicUrl(v.key)]),
      ),
    };
  }

  async publicList(query: PublicArticleListQuery) {
    const where = and(
      this.visible(),
      query.category ? eq(articleCategories.slug, query.category) : undefined,
    );
    const { rows, total } = await this.repo.publicList(
      where!,
      query.sort,
      query.pageSize,
      pageOffset(query.page, query.pageSize),
    );
    return toPage(
      rows.map(({ cover, ...r }) => ({ ...r, cover: this.image(cover) })),
      total,
      query.page,
      query.pageSize,
    );
  }

  async latest(limit: number) {
    const { rows } = await this.repo.publicList(this.visible()!, '-publishedAt', limit, 0);
    return rows.map(({ cover, ...r }) => ({ ...r, cover: this.image(cover) }));
  }

  async publicDetail(slug: string) {
    const found = await this.repo.findPublic(and(eq(articles.slug, slug), this.visible())!);
    if (!found) {
      const movedId = await this.redirects.findEntityId('ARTICLE', slug);
      if (movedId) {
        const moved = await this.repo.findPublic(and(eq(articles.id, movedId), this.visible())!);
        if (moved) return { redirectTo: `/bai-viet/${moved.article.slug}` };
      }
      throw Errors.notFound('Bài viết');
    }
    const a = found.article;
    const [cover, og] = await Promise.all([
      this.repo.media(a.coverMediaId),
      this.repo.media(a.ogImageMediaId),
    ]);
    return {
      id: a.id,
      slug: a.slug,
      title: a.title,
      excerpt: a.excerpt,
      contentHtml: a.contentHtml,
      toc: a.toc ?? [],
      isSample: a.isSample,
      category: found.category,
      author: found.authorName ? { name: found.authorName } : null,
      cover: this.image(cover),
      verificationStatus: a.verificationStatus,
      publishedAt: a.publishedAt,
      updatedAt: a.updatedAt,
      seo: {
        title: a.seoTitle,
        description: a.seoDescription ?? a.excerpt,
        ogImage: this.image(og ?? cover)?.url ?? null,
        noindex: a.isSample,
      },
    };
  }

  /** Bài cùng chuyên mục, mới nhất trước (tối đa 4). */
  async related(slug: string) {
    const found = await this.repo.findPublic(and(eq(articles.slug, slug), this.visible())!);
    if (!found) throw Errors.notFound('Bài viết');
    const { rows } = await this.repo.publicList(
      and(
        this.visible(),
        eq(articles.categoryId, found.article.categoryId),
        ne(articles.id, found.article.id),
      )!,
      '-publishedAt',
      4,
      0,
    );
    return rows.map(({ cover, ...r }) => ({ ...r, cover: this.image(cover) }));
  }
}

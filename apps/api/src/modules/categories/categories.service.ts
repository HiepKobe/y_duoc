import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type CreateCategoryInput,
  type PublicProductListQuery,
  type ReorderCategoriesInput,
  type UpdateCategoryInput,
} from '@yduoc/shared';
import { v7 as uuidv7 } from 'uuid';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { PublicConfig } from '../../common/content/public-config.js';
import { SlugRedirectService } from '../../common/content/slug-redirect.service.js';
import { escapeLike } from '../../common/db/query.js';
import { Errors } from '../../common/errors/app-exception.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
import { categories, productCategories, products } from '../../database/schema/index.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';
import { ProductSearchIndexer } from '../products/product-search.indexer.js';
import { CategoriesRepository, type CategoryRow } from './categories.repository.js';

export const MAX_CATEGORY_DEPTH = 3;
const RESOURCE = 'category';

export interface CategoryNode {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  depth: number;
  status: CategoryRow['status'];
  isSample: boolean;
  productCount: number;
  children: CategoryNode[];
}

/** Dựng cây từ danh sách phẳng (đã sắp xếp theo depth, sortOrder). */
export function buildTree(rows: CategoryRow[], counts: Map<string, number>): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>();
  const roots: CategoryNode[] = [];
  for (const r of rows) {
    nodes.set(r.id, {
      id: r.id,
      parentId: r.parentId,
      name: r.name,
      slug: r.slug,
      description: r.description,
      sortOrder: r.sortOrder,
      depth: r.depth,
      status: r.status,
      isSample: r.isSample,
      productCount: counts.get(r.id) ?? 0,
      children: [],
    });
  }
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else if (!node.parentId) roots.push(node);
  }
  return roots;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: CategoriesRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly indexer: ProductSearchIndexer,
    private readonly redirects: SlugRedirectService,
    private readonly publicConfig: PublicConfig,
  ) {}

  /* ---------------- Admin ---------------- */

  async adminTree(): Promise<CategoryNode[]> {
    const [rows, counts] = await Promise.all([
      this.repo.findAll(),
      this.repo.directProductCounts(),
    ]);
    return buildTree(rows, counts);
  }

  async get(id: string): Promise<CategoryRow> {
    const row = await this.repo.findById(id);
    if (!row) throw Errors.notFound('Danh mục');
    return row;
  }

  async create(input: CreateCategoryInput): Promise<CategoryRow> {
    const parent = input.parentId ? await this.repo.findById(input.parentId) : undefined;
    if (input.parentId && !parent)
      throw Errors.validation([
        { field: 'parentId', code: 'not_found', message: 'Danh mục cha không tồn tại' },
      ]);
    const depth = (parent?.depth ?? 0) + 1;
    if (depth > MAX_CATEGORY_DEPTH) {
      throw Errors.validation([
        {
          field: 'parentId',
          code: 'too_deep',
          message: `Danh mục tối đa ${MAX_CATEGORY_DEPTH} cấp`,
        },
      ]);
    }
    const slug = await this.resolveSlug(input.slug, input.name);
    const id = uuidv7();
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        id,
        parentId: parent?.id ?? null,
        name: input.name,
        slug,
        description: input.description ?? null,
        imageMediaId: input.imageMediaId ?? null,
        sortOrder: input.sortOrder ?? 0,
        status: input.status ?? 'ACTIVE',
        isSample: input.isSample ?? false,
        path: `${parent?.path ?? '/'}${id}/`,
        depth,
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

  async update(id: string, input: UpdateCategoryInput): Promise<CategoryRow> {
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
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.repo.slugExists(s, id));
    }
    return this.db.transaction(async (tx) => {
      if (input.parentId !== undefined && input.parentId !== current.parentId) {
        await this.move(tx, current, input.parentId);
      }
      const { parentId: _parentId, ...rest } = input;
      const row = await this.repo.update(tx, id, rest);
      if (row.slug !== current.slug && row.status === 'ACTIVE') {
        await this.redirects.recordChange(tx, 'CATEGORY', id, current.slug, row.slug);
      }
      if (row.name !== current.name || input.parentId !== undefined) {
        await this.indexer.refreshMany(tx, await this.repo.subtreeProductIds(tx, row.path));
      }
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, row),
      });
      return row;
    });
  }

  /** PUT /admin/categories/reorder – đổi cha và thứ tự nhiều danh mục trong một transaction. */
  async reorder(items: ReorderCategoriesInput): Promise<CategoryNode[]> {
    await this.db.transaction(async (tx) => {
      for (const item of items) {
        const current = await this.repo.findById(item.id, tx);
        if (!current) throw Errors.notFound(`Danh mục ${item.id}`);
        if (item.parentId !== current.parentId) await this.move(tx, current, item.parentId);
        await this.repo.update(tx, item.id, { sortOrder: item.sortOrder });
      }
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        metadata: { reorder: items },
      });
    });
    return this.adminTree();
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    const [children, productCount] = await Promise.all([
      this.repo.childCount(id),
      this.repo.directProductCount(id),
    ]);
    if (children > 0) throw Errors.referenceConflict(`Danh mục còn ${children} danh mục con`);
    if (productCount > 0)
      throw Errors.referenceConflict(
        `Danh mục còn ${productCount} sản phẩm; hãy chuyển sản phẩm trước`,
      );
    await this.db.transaction(async (tx) => {
      await this.repo.update(tx, id, { deletedAt: new Date() });
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
  }

  /** Di chuyển nhánh `current` sang cha mới (kiểm tra vòng lặp và giới hạn độ sâu). */
  private async move(tx: Tx, current: CategoryRow, newParentId: string | null): Promise<void> {
    const parent = newParentId ? await this.repo.findById(newParentId, tx) : undefined;
    if (newParentId && !parent) {
      throw Errors.validation([
        { field: 'parentId', code: 'not_found', message: 'Danh mục cha không tồn tại' },
      ]);
    }
    if (parent && parent.path.startsWith(current.path)) {
      throw Errors.validation([
        {
          field: 'parentId',
          code: 'cycle',
          message: 'Không thể chuyển danh mục vào chính nó hoặc danh mục con của nó',
        },
      ]);
    }
    const newDepth = (parent?.depth ?? 0) + 1;
    const delta = newDepth - current.depth;
    const maxDepth = await this.repo.subtreeMaxDepth(tx, current.path);
    if (maxDepth + delta > MAX_CATEGORY_DEPTH) {
      throw Errors.validation([
        {
          field: 'parentId',
          code: 'too_deep',
          message: `Danh mục tối đa ${MAX_CATEGORY_DEPTH} cấp`,
        },
      ]);
    }
    const newPath = `${parent?.path ?? '/'}${current.id}/`;
    await this.repo.moveSubtree(tx, current.path, newPath, delta);
    await this.repo.update(tx, current.id, { parentId: parent?.id ?? null });
  }

  private async resolveSlug(slug: string | undefined, name: string): Promise<string> {
    const exists = (s: string) => this.repo.slugExists(s);
    if (slug) {
      await assertSlugAvailable(slug, exists);
      return slug;
    }
    return uniqueSlug(name, exists, 180);
  }

  /* ---------------- Public ---------------- */

  private isPublic(row: CategoryRow): boolean {
    return row.status === 'ACTIVE' && !(this.publicConfig.hideSample && row.isSample);
  }

  /** Cây danh mục public kèm số sản phẩm (cả nhánh). Ẩn danh mục INACTIVE và nhánh con của nó. */
  async publicTree(): Promise<CategoryNode[]> {
    const [rows, counts] = await Promise.all([
      this.repo.findAll(),
      this.repo.subtreePublicCounts(this.cards.visible()),
    ]);
    const visible = rows.filter((r) => this.isPublic(r));
    const ids = new Set(visible.map((r) => r.id));
    const reachable = visible.filter((r) => !r.parentId || ids.has(r.parentId));
    return buildTree(reachable, counts);
  }

  async publicDetail(slug: string) {
    const row = await this.repo.findBySlug(slug);
    if (!row || !this.isPublic(row)) {
      const movedId = await this.redirects.findEntityId('CATEGORY', slug);
      const moved = movedId ? await this.repo.findById(movedId) : undefined;
      if (moved && this.isPublic(moved)) return { redirectTo: `/danh-muc/${moved.slug}` };
      throw Errors.notFound('Danh mục');
    }
    const ancestorIds = row.path.split('/').filter(Boolean).slice(0, -1);
    const all = await this.repo.findAll();
    const byId = new Map(all.map((c) => [c.id, c]));
    const ancestors = ancestorIds.map((aid) => byId.get(aid)).filter((c): c is CategoryRow => !!c);
    if (ancestors.some((a) => !this.isPublic(a))) throw Errors.notFound('Danh mục');
    const counts = await this.repo.subtreePublicCounts(this.cards.visible());
    const children = all
      .filter((c) => c.parentId === row.id && this.isPublic(c))
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug, productCount: counts.get(c.id) ?? 0 }));
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      isSample: row.isSample,
      productCount: counts.get(row.id) ?? 0,
      breadcrumb: [...ancestors, row].map((c) => ({ name: c.name, slug: c.slug })),
      children,
    };
  }

  /** Sản phẩm thuộc danh mục và danh mục con. */
  async publicProducts(slug: string, query: PublicProductListQuery) {
    const row = await this.repo.findBySlug(slug);
    if (!row || !this.isPublic(row)) throw Errors.notFound('Danh mục');
    const inSubtree = sql`EXISTS (
      SELECT 1 FROM ${productCategories}
      JOIN ${categories} ON ${categories.id} = ${productCategories.categoryId}
      WHERE ${productCategories.productId} = ${products.id}
        AND ${categories.deletedAt} IS NULL
        AND ${categories.path} LIKE ${`${escapeLike(row.path)}%`}
    )`;
    return this.cards.page(inSubtree, query.sort, query.page, query.pageSize);
  }
}

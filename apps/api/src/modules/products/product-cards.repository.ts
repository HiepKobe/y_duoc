import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, type SQL } from 'drizzle-orm';
import type { Paginated, PrescriptionType, ProductType, VerificationStatus } from '@yduoc/shared';
import { publicVisible } from '../../common/db/query.js';
import { PublicConfig } from '../../common/content/public-config.js';
import { pageOffset, toPage } from '../../common/http/pagination.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import {
  dosageForms,
  ingredients,
  manufacturers,
  mediaFiles,
  productImages,
  productIngredients,
  products,
} from '../../database/schema/index.js';
import { StorageService } from '../../storage/storage.service.js';

export interface ImageView {
  url: string;
  alt: string | null;
  width: number;
  height: number;
  variants: Record<string, string>;
}

export interface ProductCard {
  id: string;
  slug: string;
  code: string;
  name: string;
  tradeName: string | null;
  isSample: boolean;
  productType: ProductType;
  prescriptionType: PrescriptionType;
  verificationStatus: VerificationStatus;
  manufacturer: { slug: string; name: string } | null;
  dosageForm: string | null;
  activeIngredients: { slug: string; name: string }[];
  image: ImageView | null;
  updatedAt: Date;
  publishedAt: Date | null;
}

export type ProductCardSort = 'name' | '-updatedAt' | '-views' | '-publishedAt';

const ORDER: Record<ProductCardSort, SQL[]> = {
  name: [asc(products.name)],
  '-updatedAt': [desc(products.updatedAt)],
  '-views': [desc(products.viewCount), asc(products.name)],
  '-publishedAt': [desc(products.publishedAt)],
};

/** Danh sách thẻ sản phẩm public (danh mục, hoạt chất, bệnh lý, nhà sản xuất, trang chủ). */
@Injectable()
export class ProductCardsRepository {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly storage: StorageService,
    private readonly publicConfig: PublicConfig,
  ) {}

  /** Điều kiện hiển thị public của sản phẩm. */
  visible(): SQL {
    return publicVisible(products, this.publicConfig.hideSample);
  }

  async page(
    where: SQL | undefined,
    sort: ProductCardSort,
    page: number,
    pageSize: number,
  ): Promise<Paginated<ProductCard>> {
    const condition = and(this.visible(), where);
    const [rows, [total]] = await Promise.all([
      this.select(condition, sort, pageSize, pageOffset(page, pageSize)),
      this.db.select({ value: count() }).from(products).where(condition),
    ]);
    return toPage(rows, total?.value ?? 0, page, pageSize);
  }

  list(where: SQL | undefined, sort: ProductCardSort, limit: number): Promise<ProductCard[]> {
    return this.select(and(this.visible(), where), sort, limit, 0);
  }

  private async select(
    where: SQL | undefined,
    sort: ProductCardSort,
    limit: number,
    offset: number,
  ) {
    const rows = await this.db
      .select({
        id: products.id,
        slug: products.slug,
        code: products.code,
        name: products.name,
        tradeName: products.tradeName,
        isSample: products.isSample,
        productType: products.productType,
        prescriptionType: products.prescriptionType,
        verificationStatus: products.verificationStatus,
        updatedAt: products.updatedAt,
        publishedAt: products.publishedAt,
        manufacturerSlug: manufacturers.slug,
        manufacturerName: manufacturers.name,
        dosageForm: dosageForms.name,
      })
      .from(products)
      .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
      .leftJoin(dosageForms, eq(dosageForms.id, products.dosageFormId))
      .where(where)
      .orderBy(...ORDER[sort], asc(products.id))
      .limit(limit)
      .offset(offset);
    return this.decorate(rows);
  }

  private async decorate(
    rows: (Omit<ProductCard, 'manufacturer' | 'activeIngredients' | 'image'> & {
      manufacturerSlug: string | null;
      manufacturerName: string | null;
    })[],
  ): Promise<ProductCard[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [ingredientRows, imageMap] = await Promise.all([
      this.db
        .select({
          productId: productIngredients.productId,
          slug: ingredients.slug,
          name: ingredients.name,
        })
        .from(productIngredients)
        .innerJoin(ingredients, eq(ingredients.id, productIngredients.ingredientId))
        .where(
          and(inArray(productIngredients.productId, ids), eq(productIngredients.isActive, true)),
        )
        .orderBy(asc(productIngredients.sortOrder)),
      this.primaryImages(ids),
    ]);
    const byProduct = new Map<string, { slug: string; name: string }[]>();
    for (const r of ingredientRows) {
      const list = byProduct.get(r.productId) ?? [];
      list.push({ slug: r.slug, name: r.name });
      byProduct.set(r.productId, list);
    }
    return rows.map(({ manufacturerSlug, manufacturerName, ...r }) => ({
      ...r,
      manufacturer:
        manufacturerSlug && manufacturerName
          ? { slug: manufacturerSlug, name: manufacturerName }
          : null,
      activeIngredients: byProduct.get(r.id) ?? [],
      image: imageMap.get(r.id) ?? null,
    }));
  }

  /** Ảnh chính (hoặc ảnh đầu tiên) của mỗi sản phẩm. */
  async primaryImages(productIds: string[]): Promise<Map<string, ImageView>> {
    if (!productIds.length) return new Map();
    const rows = await this.db
      .select({
        productId: productImages.productId,
        alt: productImages.alt,
        isPrimary: productImages.isPrimary,
        sortOrder: productImages.sortOrder,
        media: mediaFiles,
      })
      .from(productImages)
      .innerJoin(mediaFiles, eq(mediaFiles.id, productImages.mediaId))
      .where(inArray(productImages.productId, productIds))
      .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));
    const map = new Map<string, ImageView>();
    for (const r of rows) {
      if (!map.has(r.productId)) map.set(r.productId, this.imageView(r.media, r.alt));
    }
    return map;
  }

  imageView(media: typeof mediaFiles.$inferSelect, alt: string | null): ImageView {
    return {
      url: this.storage.getPublicUrl(media.storageKey),
      alt,
      width: media.width,
      height: media.height,
      variants: Object.fromEntries(
        Object.entries(media.variants).map(([name, v]) => [name, this.storage.getPublicUrl(v.key)]),
      ),
    };
  }
}

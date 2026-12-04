import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  SAMPLE_MEDICAL_TEXT,
  SAMPLE_PREFIX,
  slugifyVi,
  type ContentStatus,
  type ProductType,
} from '@yduoc/shared';
import { buildToc, htmlToText, sanitizeRichText } from '../../common/utils/html.js';
import type { Db } from '../database.module.js';
import {
  administrationRoutes,
  articleCategories,
  articles,
  dataSources,
  diseases,
  dosageForms,
  ingredients,
  manufacturers,
  productCategories,
  productDiseases,
  productFacts,
  productIngredients,
  products,
} from '../schema/index.js';

/**
 * DỮ LIỆU MẪU (CLAUDE.md – luật dữ liệu y dược):
 * - mọi bản ghi `is_sample = true` và tên bắt đầu bằng "[MẪU]";
 * - tên sản phẩm/hoạt chất/bệnh lý/nhà sản xuất là tên GIẢ ĐỊNH (A, B, 01…) để không ngầm khẳng định
 *   thành phần, chỉ định… của một sản phẩm thật;
 * - trường y khoa để trống ("Chưa có thông tin") hoặc chỉ chứa SAMPLE_MEDICAL_TEXT;
 * - không có hàm lượng, liều dùng, số đăng ký, chống chỉ định… nào được điền.
 */

const SAMPLE_HTML = `<p>${SAMPLE_MEDICAL_TEXT}</p>`;
const sample = (name: string) => `${SAMPLE_PREFIX} ${name}`;
const NOW = () => new Date();

const SAMPLE_SOURCE = {
  name: sample('Dữ liệu mẫu nội bộ'),
  sourceType: 'INTERNAL_SAMPLE' as const,
  description:
    'Nguồn dùng cho dữ liệu mẫu phục vụ phát triển và trình diễn giao diện. Không phải thông tin y khoa.',
  legalNote: SAMPLE_MEDICAL_TEXT,
  isSample: true,
};

export interface SampleSummary {
  manufacturers: number;
  ingredients: number;
  diseases: number;
  products: number;
  articles: number;
}

export async function seedSampleData(
  db: Db,
  categoryIds: Map<string, string>,
): Promise<SampleSummary> {
  return db.transaction(async (tx) => {
    /* ---------- Nguồn mẫu ---------- */
    let [source] = await tx
      .select({ id: dataSources.id })
      .from(dataSources)
      .where(and(eq(dataSources.name, SAMPLE_SOURCE.name), isNull(dataSources.deletedAt)));
    if (!source)
      [source] = await tx
        .insert(dataSources)
        .values(SAMPLE_SOURCE)
        .returning({ id: dataSources.id });
    const sourceId = source!.id;
    const provenance = { dataSourceId: sourceId, verificationStatus: 'PENDING' as const };

    /* ---------- Nhà sản xuất ---------- */
    const manufacturerIds: string[] = [];
    for (const letter of ['A', 'B', 'C', 'D']) {
      const name = sample(`Công ty dược phẩm ${letter}`);
      const slug = slugifyVi(name, 220);
      const [existing] = await tx
        .select({ id: manufacturers.id })
        .from(manufacturers)
        .where(and(eq(manufacturers.slug, slug), isNull(manufacturers.deletedAt)));
      if (existing) {
        manufacturerIds.push(existing.id);
        continue;
      }
      const [row] = await tx
        .insert(manufacturers)
        .values({ name, slug, isSample: true, description: SAMPLE_MEDICAL_TEXT, ...provenance })
        .returning({ id: manufacturers.id });
      manufacturerIds.push(row!.id);
    }

    /* ---------- Hoạt chất ---------- */
    const ingredientIds: string[] = [];
    for (const [i, letter] of ['A', 'B', 'C', 'D', 'E', 'F'].entries()) {
      const name = sample(`Hoạt chất ${letter}`);
      const slug = slugifyVi(name, 220);
      const [existing] = await tx
        .select({ id: ingredients.id })
        .from(ingredients)
        .where(and(eq(ingredients.slug, slug), isNull(ingredients.deletedAt)));
      if (existing) {
        ingredientIds.push(existing.id);
        continue;
      }
      const published = i < 5;
      const [row] = await tx
        .insert(ingredients)
        .values({
          name,
          slug,
          nameEn: `[SAMPLE] Ingredient ${letter}`,
          descriptionHtml: SAMPLE_HTML,
          isSample: true,
          status: published ? 'PUBLISHED' : 'DRAFT',
          publishedAt: published ? NOW() : null,
          ...provenance,
        })
        .returning({ id: ingredients.id });
      ingredientIds.push(row!.id);
    }

    /* ---------- Bệnh lý ---------- */
    const diseaseIds: string[] = [];
    for (const [i, letter] of ['A', 'B', 'C', 'D'].entries()) {
      const name = sample(`Bệnh lý ${letter}`);
      const slug = slugifyVi(name, 220);
      const [existing] = await tx
        .select({ id: diseases.id })
        .from(diseases)
        .where(and(eq(diseases.slug, slug), isNull(diseases.deletedAt)));
      if (existing) {
        diseaseIds.push(existing.id);
        continue;
      }
      const published = i < 3;
      const [row] = await tx
        .insert(diseases)
        .values({
          name,
          slug,
          summary: SAMPLE_MEDICAL_TEXT,
          contentHtml: SAMPLE_HTML,
          isSample: true,
          status: published ? 'PUBLISHED' : 'DRAFT',
          publishedAt: published ? NOW() : null,
          ...provenance,
        })
        .returning({ id: diseases.id });
      diseaseIds.push(row!.id);
    }

    /* ---------- Sản phẩm ---------- */
    const [dosageForm] = await tx.select({ id: dosageForms.id }).from(dosageForms).limit(1);
    const [route] = await tx
      .select({ id: administrationRoutes.id })
      .from(administrationRoutes)
      .limit(1);
    const plan: { type: ProductType; label: string; category: string; count: number }[] = [
      { type: 'DRUG', label: 'Thuốc mẫu', category: 'giam-dau-ha-sot', count: 4 },
      { type: 'DRUG', label: 'Thuốc mẫu', category: 'ho-hap', count: 3 },
      { type: 'DRUG', label: 'Thuốc mẫu', category: 'tieu-hoa', count: 2 },
      {
        type: 'SUPPLEMENT',
        label: 'Thực phẩm chức năng mẫu',
        category: 'bo-sung-vitamin-khoang-chat',
        count: 3,
      },
      { type: 'HERBAL', label: 'Dược liệu mẫu', category: 'duoc-lieu', count: 2 },
      {
        type: 'MEDICAL_DEVICE',
        label: 'Thiết bị y tế mẫu',
        category: 'thiet-bi-do-theo-doi-suc-khoe',
        count: 3,
      },
      { type: 'PERSONAL_CARE', label: 'Sản phẩm chăm sóc mẫu', category: 'cham-soc-da', count: 3 },
    ];
    const productIds: string[] = [];
    let n = 0;
    for (const group of plan) {
      for (let k = 0; k < group.count; k++) {
        n++;
        const code = `MAU-${String(n).padStart(4, '0')}`;
        const name = sample(`${group.label} ${String(n).padStart(2, '0')}`);
        const [existing] = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.code, code), isNull(products.deletedAt)));
        if (existing) {
          productIds.push(existing.id);
          continue;
        }
        // 16 PUBLISHED, còn lại DRAFT / PENDING_REVIEW để có dữ liệu cho màn quản trị.
        const status: ContentStatus =
          n % 10 === 0 ? 'PENDING_REVIEW' : n % 10 === 5 && n > 10 ? 'DRAFT' : 'PUBLISHED';
        const isDrug = group.type === 'DRUG';
        const [row] = await tx
          .insert(products)
          .values({
            code,
            name,
            slug: slugifyVi(name, 260),
            productType: group.type,
            prescriptionType: group.type === 'DRUG' ? 'UNKNOWN' : 'NOT_APPLICABLE',
            manufacturerId: manufacturerIds[n % manufacturerIds.length] ?? null,
            dosageFormId: isDrug ? (dosageForm?.id ?? null) : null,
            administrationRouteId: isDrug ? (route?.id ?? null) : null,
            shortDescription: SAMPLE_MEDICAL_TEXT,
            isSample: true,
            status,
            publishedAt: status === 'PUBLISHED' ? NOW() : null,
            ...provenance,
          })
          .returning({ id: products.id });
        const productId = row!.id;
        productIds.push(productId);

        const categoryId = categoryIds.get(group.category);
        if (categoryId)
          await tx.insert(productCategories).values({ productId, categoryId, isPrimary: true });

        // Liên kết hoạt chất GIẢ ĐỊNH, không có hàm lượng (chỉ minh họa cấu trúc dữ liệu).
        if (isDrug || group.type === 'SUPPLEMENT' || group.type === 'HERBAL') {
          await tx.insert(productIngredients).values({
            productId,
            ingredientId: ingredientIds[n % 5]!,
            sortOrder: 0,
            ...provenance,
          });
        }
        await tx.insert(productFacts).values({
          productId,
          factType: 'DESCRIPTION',
          contentHtml: SAMPLE_HTML,
          contentText: htmlToText(SAMPLE_HTML),
          ...provenance,
        });
        if (isDrug && n % 2 === 0) {
          await tx.insert(productDiseases).values({
            productId,
            diseaseId: diseaseIds[n % 3]!,
            relationType: 'RELATED',
            ...provenance,
          });
        }
      }
    }
    await tx.execute(sql`select refresh_product_search(id) from products`);

    /* ---------- Bài viết ---------- */
    const catName = sample('Hướng dẫn sử dụng hệ thống');
    const catSlug = slugifyVi(catName, 170);
    let [articleCategory] = await tx
      .select({ id: articleCategories.id })
      .from(articleCategories)
      .where(and(eq(articleCategories.slug, catSlug), isNull(articleCategories.deletedAt)));
    if (!articleCategory) {
      [articleCategory] = await tx
        .insert(articleCategories)
        .values({
          name: catName,
          slug: catSlug,
          isSample: true,
          description: 'Bài viết mẫu về cách dùng website.',
        })
        .returning({ id: articleCategories.id });
    }
    // Nội dung bài mẫu chỉ nói về cách dùng website – không có nội dung y khoa.
    const articleTopics = [
      'Cách đọc trang thông tin sản phẩm',
      'Ý nghĩa của trạng thái xác minh',
      'Vì sao một số mục hiển thị "Chưa có thông tin"',
      'Cách tìm kiếm sản phẩm theo tên không dấu',
      'Nhãn dữ liệu mẫu nghĩa là gì',
      'Cách gửi phản hồi về thông tin chưa chính xác',
    ];
    let articleCount = 0;
    for (const [i, topic] of articleTopics.entries()) {
      const title = sample(topic);
      const slug = slugifyVi(title, 260);
      const [existing] = await tx
        .select({ id: articles.id })
        .from(articles)
        .where(and(eq(articles.slug, slug), isNull(articles.deletedAt)));
      if (existing) {
        articleCount++;
        continue;
      }
      const { html, toc } = buildToc(
        sanitizeRichText(
          `<p>${SAMPLE_MEDICAL_TEXT}</p><h2>Giới thiệu</h2><p>Đây là bài viết mẫu dùng để trình diễn bố cục trang bài viết.</p>` +
            `<h2>Nội dung chính</h2><p>Nội dung sẽ được biên tập viên thay thế bằng bài viết thật đã qua kiểm duyệt.</p>` +
            `<h3>Ghi chú</h3><p>Thông tin chỉ để tham khảo, không thay thế tư vấn của bác sĩ, dược sĩ.</p>`,
        ),
      );
      const published = i < 5;
      await tx.insert(articles).values({
        categoryId: articleCategory!.id,
        title,
        slug,
        excerpt: SAMPLE_MEDICAL_TEXT,
        contentHtml: html,
        toc,
        isSample: true,
        status: published ? 'PUBLISHED' : 'DRAFT',
        publishedAt: published ? NOW() : null,
      });
      articleCount++;
    }

    return {
      manufacturers: manufacturerIds.length,
      ingredients: ingredientIds.length,
      diseases: diseaseIds.length,
      products: productIds.length,
      articles: articleCount,
    };
  });
}

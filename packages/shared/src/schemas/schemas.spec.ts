import { describe, expect, it } from 'vitest';
import {
  createProductSchema,
  paginationQuerySchema,
  productDiseasesSchema,
  productFactSchema,
  productIngredientsSchema,
} from './index.js';

const uuid = '01a24011-5e53-74d7-af74-5656545ecdb2';

describe('Schema sản phẩm (luật dữ liệu y dược)', () => {
  it('dữ liệu mẫu bắt buộc tiền tố [MẪU] và ngược lại', () => {
    expect(
      createProductSchema.safeParse({ name: 'Sản phẩm', productType: 'DRUG', isSample: true })
        .success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({
        name: '[MẪU] Sản phẩm',
        productType: 'DRUG',
        isSample: false,
      }).success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({ name: '[MẪU] Sản phẩm', productType: 'DRUG', isSample: true })
        .success,
    ).toBe(true);
  });

  it('số đăng ký phải kèm nguồn; URL nguồn phải kèm ngày truy cập', () => {
    expect(
      createProductSchema.safeParse({ name: 'SP', productType: 'DRUG', registrationNumber: 'VD-1' })
        .success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({
        name: 'SP',
        productType: 'DRUG',
        registrationNumber: 'VD-1',
        sourceUrl: 'https://a.vn',
      }).success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({
        name: 'SP',
        productType: 'DRUG',
        registrationNumber: 'VD-1',
        sourceUrl: 'https://a.vn',
        sourceAccessedAt: '2026-12-01',
      }).success,
    ).toBe(true);
  });

  it('fact, hàm lượng, liên kết bệnh lý bắt buộc có nguồn', () => {
    expect(productFactSchema.safeParse({ html: '<p>x</p>' }).success).toBe(false);
    expect(productFactSchema.safeParse({ html: '<p>x</p>', dataSourceId: uuid }).success).toBe(
      true,
    );
    expect(
      productIngredientsSchema.safeParse([{ ingredientId: uuid, strengthValue: 5 }]).success,
    ).toBe(false);
    expect(productIngredientsSchema.safeParse([{ ingredientId: uuid }]).success).toBe(true);
    expect(
      productDiseasesSchema.safeParse([{ diseaseId: uuid, relationType: 'RELATED' }]).success,
    ).toBe(false);
  });

  it('chỉ nhận URL http(s)', () => {
    expect(
      productFactSchema.safeParse({
        html: 'x',
        sourceUrl: 'javascript:alert(1)',
        sourceAccessedAt: '2026-12-01',
      }).success,
    ).toBe(false);
  });

  it('phân trang: mặc định và giới hạn', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.safeParse({ pageSize: '51' }).success).toBe(false);
  });
});

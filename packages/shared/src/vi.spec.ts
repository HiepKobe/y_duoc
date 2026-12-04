import { describe, expect, it } from 'vitest';
import { normalizeVi, slugifyVi } from './vi.js';

describe('normalizeVi / slugifyVi', () => {
  it('bỏ dấu, đ → d, gộp khoảng trắng', () => {
    expect(normalizeVi('  Thuốc HẠ   sốt – Đông y 500mg! ')).toBe('thuoc ha sot dong y 500mg');
  });

  it('slug hợp lệ, cắt độ dài không để dấu gạch cuối', () => {
    expect(slugifyVi('[MẪU] Viên nén Đặc biệt')).toBe('mau-vien-nen-dac-biet');
    const long = slugifyVi('Một hai ba bốn năm sáu bảy tám', 12);
    expect(long.length).toBeLessThanOrEqual(12);
    expect(long.endsWith('-')).toBe(false);
  });
});

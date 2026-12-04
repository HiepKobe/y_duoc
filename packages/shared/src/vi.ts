/**
 * Chuẩn hóa tiếng Việt – PHẢI cho kết quả giống hệt hàm SQL `vi_normalize`
 * (DATABASE_DESIGN §5.1): bỏ dấu, đ→d, chữ thường, gộp ký tự không phải [a-z0-9] thành 1 khoảng trắng.
 */
export function normalizeVi(input: string): string {
  return input
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'))
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Slug tiếng Việt không dấu, kebab-case, tối đa `maxLength` ký tự. */
export function slugifyVi(input: string, maxLength = 200): string {
  const slug = normalizeVi(input).replace(/ /g, '-');
  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength);
  const lastDash = cut.lastIndexOf('-');
  return (lastDash > maxLength / 2 ? cut.slice(0, lastDash) : cut).replace(/-+$/, '');
}

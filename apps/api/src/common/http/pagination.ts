import type { PageMeta, Paginated } from '@yduoc/shared';

export function pageOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

export function toPage<T>(data: T[], total: number, page: number, pageSize: number): Paginated<T> {
  const meta: PageMeta = { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  return { data, meta };
}

import { buildTree } from './categories.service.js';
import type { CategoryRow } from './categories.repository.js';

const row = (id: string, parentId: string | null, depth: number, name = id): CategoryRow =>
  ({
    id,
    parentId,
    name,
    slug: id,
    description: null,
    imageMediaId: null,
    sortOrder: 0,
    status: 'ACTIVE',
    isSample: false,
    path: '/',
    depth,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    createdBy: null,
    updatedBy: null,
  }) as CategoryRow;

describe('buildTree', () => {
  it('dựng cây theo parentId, gắn productCount', () => {
    const tree = buildTree(
      [row('a', null, 1), row('b', 'a', 2), row('c', 'b', 3), row('d', null, 1)],
      new Map([['b', 5]]),
    );
    expect(tree.map((n) => n.id)).toEqual(['a', 'd']);
    expect(tree[0]!.children[0]!.productCount).toBe(5);
    expect(tree[0]!.children[0]!.children[0]!.id).toBe('c');
  });

  it('bỏ nút mồ côi (cha bị ẩn/xóa) thay vì đưa lên gốc', () => {
    const tree = buildTree([row('x', 'khong-co', 2)], new Map());
    expect(tree).toEqual([]);
  });
});

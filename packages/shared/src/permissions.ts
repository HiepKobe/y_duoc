/**
 * Permission `resource:action` và ma trận mặc định (RBAC_DESIGN §3, §4).
 * Seed đọc từ đây; lúc chạy, DB là nguồn sự thật.
 */
const CONTENT_ACTIONS = [
  'read',
  'create',
  'update',
  'delete',
  'submit',
  'verify',
  'publish',
] as const;

export const PERMISSIONS = [
  'dashboard:read',
  ...CONTENT_ACTIONS.map((a) => `product:${a}` as const),
  'product:restore',
  'product:import',
  'product:export',
  ...CONTENT_ACTIONS.map((a) => `ingredient:${a}` as const),
  ...CONTENT_ACTIONS.map((a) => `disease:${a}` as const),
  ...CONTENT_ACTIONS.map((a) => `article:${a}` as const),
  'category:read',
  'category:manage',
  'article_category:manage',
  'manufacturer:read',
  'manufacturer:manage',
  'data_source:read',
  'data_source:manage',
  'lookup:manage',
  'media:upload',
  'media:delete',
  'review:read',
  'user:read',
  'user:create',
  'user:update',
  'user:lock',
  'user:delete',
  'user:assign_role',
  'role:read',
  'role:manage',
  'audit:read',
  'contact:read',
  'contact:manage',
  'profile:update_own',
  'favorite:manage_own',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_DESCRIPTIONS: Partial<Record<Permission, string>> = {
  'dashboard:read': 'Xem thống kê quản trị',
  'product:update': 'Sửa sản phẩm (bản đã xuất bản phải qua duyệt)',
  'product:verify': 'Duyệt / từ chối và xác minh nội dung chuyên môn',
  'product:publish': 'Xuất bản sau khi duyệt, ẩn / hiện lại',
  'user:assign_role': 'Gán / gỡ vai trò (theo luật chống nâng quyền)',
  'role:manage': 'Quản lý vai trò và ma trận quyền',
  'profile:update_own': 'Sửa hồ sơ của chính mình',
  'favorite:manage_own': 'Quản lý sản phẩm yêu thích của chính mình',
};

export const ROLE_CODES = [
  'SUPER_ADMIN',
  'ADMIN',
  'PHARMACIST',
  'EDITOR',
  'USER',
  'GUEST',
] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export interface RoleDefinition {
  code: RoleCode;
  name: string;
  description: string;
  level: number;
  /** GUEST không gán được cho tài khoản. */
  assignable: boolean;
}

export const ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Quản trị tối cao',
    description: 'Toàn quyền, quản lý vai trò và quyền',
    level: 100,
    assignable: true,
  },
  {
    code: 'ADMIN',
    name: 'Quản trị viên',
    description: 'Quản lý dữ liệu và người dùng cấp thấp hơn; không xác minh chuyên môn',
    level: 80,
    assignable: true,
  },
  {
    code: 'PHARMACIST',
    name: 'Dược sĩ kiểm duyệt',
    description: 'Duyệt, xác minh và xuất bản nội dung chuyên môn',
    level: 60,
    assignable: true,
  },
  {
    code: 'EDITOR',
    name: 'Biên tập viên',
    description: 'Tạo, sửa, gửi duyệt nội dung',
    level: 50,
    assignable: true,
  },
  {
    code: 'USER',
    name: 'Người dùng',
    description: 'Hồ sơ cá nhân và sản phẩm yêu thích',
    level: 10,
    assignable: true,
  },
  {
    code: 'GUEST',
    name: 'Khách',
    description: 'Chưa đăng nhập; chỉ xem nội dung công khai',
    level: 0,
    assignable: false,
  },
];

const OWN: Permission[] = ['profile:update_own', 'favorite:manage_own'];
const EDITOR_CONTENT = (r: 'product' | 'ingredient' | 'disease' | 'article'): Permission[] => [
  `${r}:read`,
  `${r}:create`,
  `${r}:update`,
  `${r}:submit`,
];

const EDITOR: Permission[] = [
  'dashboard:read',
  ...EDITOR_CONTENT('product'),
  'product:import',
  'product:export',
  ...EDITOR_CONTENT('ingredient'),
  ...EDITOR_CONTENT('disease'),
  ...EDITOR_CONTENT('article'),
  'category:read',
  'category:manage',
  'article_category:manage',
  'manufacturer:read',
  'manufacturer:manage',
  'data_source:read',
  'media:upload',
  'review:read',
  ...OWN,
];

const PHARMACIST: Permission[] = [
  'dashboard:read',
  ...(['product', 'ingredient', 'disease', 'article'] as const).flatMap((r): Permission[] => [
    `${r}:read`,
    `${r}:update`,
    `${r}:submit`,
    `${r}:verify`,
    `${r}:publish`,
  ]),
  'product:export',
  'category:read',
  'manufacturer:read',
  'manufacturer:manage',
  'data_source:read',
  'data_source:manage',
  'media:upload',
  'review:read',
  ...OWN,
];

const ADMIN: Permission[] = PERMISSIONS.filter(
  (p) => !p.endsWith(':verify') && p !== 'role:manage',
);

export const ROLE_DEFAULTS: Record<RoleCode, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  ADMIN,
  PHARMACIST,
  EDITOR,
  USER: OWN,
  GUEST: [],
};

export function parsePermission(code: string): { resource: string; action: string } {
  const [resource, action] = code.split(':');
  if (!resource || !action) throw new Error(`Permission không hợp lệ: ${code}`);
  return { resource, action };
}

/** Resource ứng với loại nội dung qua quy trình duyệt (RBAC_DESIGN §5). */
export const CONTENT_RESOURCE_BY_ENTITY = {
  PRODUCT: 'product',
  ARTICLE: 'article',
  INGREDIENT: 'ingredient',
  DISEASE: 'disease',
} as const;
export type ContentResource =
  (typeof CONTENT_RESOURCE_BY_ENTITY)[keyof typeof CONTENT_RESOURCE_BY_ENTITY];

/** Role có permission `role:manage` phải ở level cao nhất (RBAC_DESIGN §4.1 luật 4). */
export const SUPER_ADMIN_LEVEL = 100;

/** Kiểm tra quyền phía FE (chỉ là UX – backend quyết định). */
export function hasPermission(
  granted: Iterable<string> | null | undefined,
  ...required: string[]
): boolean {
  if (!granted) return false;
  const set = granted instanceof Set ? (granted as Set<string>) : new Set(granted);
  return required.every((p) => set.has(p));
}

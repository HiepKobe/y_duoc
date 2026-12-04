import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  index,
  inet,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  citext,
  createdAt,
  idColumn,
  notDeleted,
  timestamps,
  tzColumn,
  userStatusEnum,
} from './columns.js';
import { mediaFiles } from './system.js';

export const users = pgTable(
  'users',
  {
    id: idColumn(),
    email: citext('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 20 }),
    avatarMediaId: uuid('avatar_media_id').references((): AnyPgColumn => mediaFiles.id, {
      onDelete: 'set null',
    }),
    status: userStatusEnum('status').notNull().default('ACTIVE'),
    tokenVersion: integer('token_version').notNull().default(0),
    emailVerifiedAt: tzColumn('email_verified_at'),
    lastLoginAt: tzColumn('last_login_at'),
    lockedReason: text('locked_reason'),
    ...timestamps(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('users_email_uq').on(t.email).where(notDeleted),
    index('users_status_idx').on(t.status),
    index('users_created_at_idx').on(t.createdAt.desc()),
  ],
);

export const roles = pgTable('roles', {
  id: idColumn(),
  code: varchar('code', { length: 50 }).notNull().unique('roles_code_uq'),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  level: smallint('level').notNull(),
  isSystem: boolean('is_system').notNull().default(false),
  isAssignable: boolean('is_assignable').notNull().default(true),
  ...timestamps(),
});

export const permissions = pgTable(
  'permissions',
  {
    id: idColumn(),
    code: varchar('code', { length: 80 }).notNull().unique('permissions_code_uq'),
    resource: varchar('resource', { length: 40 }).notNull(),
    action: varchar('action', { length: 40 }).notNull(),
    description: text('description'),
    createdAt: createdAt(),
  },
  (t) => [unique('permissions_resource_action_uq').on(t.resource, t.action)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
    assignedAt: createdAt().default(sql`now()`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] }), index('user_roles_role_idx').on(t.roleId)],
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.roleId, t.permissionId] }),
    index('role_permissions_permission_idx').on(t.permissionId),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: idColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique('refresh_tokens_hash_uq'),
    expiresAt: tzColumn('expires_at').notNull(),
    revokedAt: tzColumn('revoked_at'),
    replacedById: uuid('replaced_by_id').references((): AnyPgColumn => refreshTokens.id, {
      onDelete: 'set null',
    }),
    userAgent: varchar('user_agent', { length: 255 }),
    ip: inet('ip'),
    createdAt: createdAt(),
  },
  (t) => [
    index('refresh_tokens_user_idx').on(t.userId),
    index('refresh_tokens_family_idx').on(t.familyId),
    index('refresh_tokens_expires_idx').on(t.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: idColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique('password_reset_tokens_hash_uq'),
    expiresAt: tzColumn('expires_at').notNull(),
    usedAt: tzColumn('used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('password_reset_tokens_user_idx').on(t.userId)],
);

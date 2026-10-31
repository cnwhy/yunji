import { pgTable, text, integer, bigint, timestamp, index, primaryKey } from 'drizzle-orm/pg-core'

/**
 * PostgreSQL 方言的表结构定义（Supabase / 自建 Postgres）
 *
 * 与 sqlite.ts 保持列名、语义一致：
 * - 布尔标志继续用 0/1 整数，与旧版数据和前端约定兼容
 * - created_at 等时间列用 timestamp + mode:'string'，读取结果与 SQLite 的字符串表现一致
 * - expires_at 为毫秒时间戳，超过 int32 范围必须用 bigint
 */

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  role: text('role').notNull().default('user'),
  is_disabled: integer('is_disabled').notNull().default(0),
  is_public: integer('is_public').notNull().default(0),
  is_default: integer('is_default').notNull().default(0),
  created_at: timestamp('created_at', { mode: 'string' }).notNull().defaultNow()
})

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_categories_user_id').on(table.user_id)
])

export const environments = pgTable('environments', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#3b82f6'),
  sort_order: integer('sort_order').notNull().default(0),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_environments_user_id').on(table.user_id)
])

export const sites = pgTable('sites', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon').default(''),
  category_id: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
  sort_order: integer('sort_order').notNull().default(0),
  remark: text('remark').default(''),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_sites_category_id').on(table.category_id),
  index('idx_sites_user_id').on(table.user_id)
])

export const siteUrls = pgTable('site_urls', {
  id: text('id').primaryKey(),
  site_id: text('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
  environment_id: text('environment_id').notNull().references(() => environments.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_site_urls_site_id').on(table.site_id),
  index('idx_site_urls_environment_id').on(table.environment_id)
])

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updated_at: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow()
})

/** 每个空间（用户）自己的外观设置，覆盖 system_settings 中的全局默认值 */
export const userSettings = pgTable('user_settings', {
  user_id: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  value: text('value').notNull().default(''),
  updated_at: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow()
}, (table) => [
  primaryKey({ columns: [table.user_id, table.key] })
])

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  username: text('username').notNull(),
  role: text('role').notNull().default('user'),
  is_disabled: integer('is_disabled').notNull().default(0),
  is_public: integer('is_public').notNull().default(0),
  is_default: integer('is_default').notNull().default(0),
  max_age: integer('max_age').notNull().default(86400),
  expires_at: bigint('expires_at', { mode: 'number' }).notNull(),
  created_at: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  last_accessed_at: timestamp('last_accessed_at', { mode: 'string' }).notNull().defaultNow()
}, (table) => [
  index('idx_sessions_user_id').on(table.user_id),
  index('idx_sessions_expires_at').on(table.expires_at)
])

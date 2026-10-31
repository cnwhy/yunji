import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, index, primaryKey } from 'drizzle-orm/sqlite-core'

/**
 * SQLite 方言的表结构定义（主库 data/navigation.db）
 *
 * 注意：属性名刻意与数据库列名保持一致（snake_case），
 * 这样仓储层返回的行结构与旧版裸 SQL 查询结果完全兼容。
 */

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  role: text('role').notNull().default('user'),
  is_disabled: integer('is_disabled').notNull().default(0),
  is_public: integer('is_public').notNull().default(0),
  is_default: integer('is_default').notNull().default(0),
  created_at: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`)
})

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_categories_user_id').on(table.user_id)
])

export const environments = sqliteTable('environments', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#3b82f6'),
  sort_order: integer('sort_order').notNull().default(0),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_environments_user_id').on(table.user_id)
])

export const sites = sqliteTable('sites', {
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

export const siteUrls = sqliteTable('site_urls', {
  id: text('id').primaryKey(),
  site_id: text('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
  environment_id: text('environment_id').notNull().references(() => environments.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' })
}, (table) => [
  index('idx_site_urls_site_id').on(table.site_id),
  index('idx_site_urls_environment_id').on(table.environment_id)
])

export const systemSettings = sqliteTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updated_at: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`)
})

/** 每个空间（用户）自己的外观设置，覆盖 system_settings 中的全局默认值 */
export const userSettings = sqliteTable('user_settings', {
  user_id: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  value: text('value').notNull().default(''),
  updated_at: text('updated_at').notNull().default(sql`CURRENT_TIMESTAMP`)
}, (table) => [
  primaryKey({ columns: [table.user_id, table.key] })
])

// ---- Session 表（独立文件 data/sessions.db）----

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  username: text('username').notNull(),
  role: text('role').notNull().default('user'),
  is_disabled: integer('is_disabled').notNull().default(0),
  is_public: integer('is_public').notNull().default(0),
  is_default: integer('is_default').notNull().default(0),
  max_age: integer('max_age').notNull().default(86400),
  // 毫秒时间戳，SQLite INTEGER 为 64 位足够
  expires_at: integer('expires_at').notNull(),
  created_at: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  last_accessed_at: text('last_accessed_at').notNull().default(sql`CURRENT_TIMESTAMP`)
}, (table) => [
  index('idx_sessions_user_id').on(table.user_id),
  index('idx_sessions_expires_at').on(table.expires_at)
])

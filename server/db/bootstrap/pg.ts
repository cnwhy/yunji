import type { Sql } from 'postgres'

/**
 * PostgreSQL 运行时建表逻辑（Supabase / 自建）
 * ALTER TABLE ... ADD COLUMN IF NOT EXISTS 原生支持，无需像 SQLite 那样查表结构
 */
export async function bootstrapPostgres(client: Sql): Promise<void> {
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_disabled INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS environments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      sort_order INTEGER NOT NULL DEFAULT 0,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT DEFAULT '',
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      remark TEXT DEFAULT '',
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      value TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, key)
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS site_urls (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      environment_id TEXT NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_disabled INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      max_age INTEGER NOT NULL DEFAULT 86400,
      expires_at BIGINT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_accessed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_site_urls_site_id ON site_urls(site_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_site_urls_environment_id ON site_urls(environment_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_sites_user_id ON sites(user_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_environments_user_id ON environments(user_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`)
  await client.unsafe(`CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`)

  // 旧版本升级补列（与 server/db/schema/pg.ts 保持同步）
  await client.unsafe(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_disabled INTEGER NOT NULL DEFAULT 0`)
  await client.unsafe(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_public INTEGER NOT NULL DEFAULT 0`)
  await client.unsafe(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_default INTEGER NOT NULL DEFAULT 0`)
  await client.unsafe(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS remark TEXT DEFAULT ''`)
  await client.unsafe(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE`)
  await client.unsafe(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE`)
  await client.unsafe(`ALTER TABLE environments ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE`)
  await client.unsafe(`ALTER TABLE site_urls ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE`)
}

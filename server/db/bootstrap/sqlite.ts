import Database from 'better-sqlite3'

/**
 * SQLite 运行时建表/升级逻辑
 * 兼容旧版数据库：CREATE TABLE IF NOT EXISTS + PRAGMA 检查补列
 */
export function bootstrapSqlite(db: Database.Database): void {
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_disabled INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      user_id TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS environments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      sort_order INTEGER NOT NULL DEFAULT 0,
      user_id TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT DEFAULT '',
      category_id TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      remark TEXT DEFAULT '',
      user_id TEXT,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS site_urls (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      environment_id TEXT NOT NULL,
      url TEXT NOT NULL,
      user_id TEXT,
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
      FOREIGN KEY (environment_id) REFERENCES environments(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  db.exec(`CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_site_urls_site_id ON site_urls(site_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_site_urls_environment_id ON site_urls(environment_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sites_user_id ON sites(user_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_environments_user_id ON environments(user_id)`)

  // 为旧版本数据库补列（与 server/db/schema/sqlite.ts 保持同步）
  const ensureColumn = (table: string, column: string, ddl: string) => {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!columns.some((col) => col.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`)
    }
  }

  ensureColumn('users', 'is_disabled', 'is_disabled INTEGER NOT NULL DEFAULT 0')
  ensureColumn('users', 'is_public', 'is_public INTEGER NOT NULL DEFAULT 0')
  ensureColumn('users', 'is_default', 'is_default INTEGER NOT NULL DEFAULT 0')
  ensureColumn('sites', 'remark', `remark TEXT DEFAULT ''`)
  ensureColumn('sites', 'user_id', 'user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  ensureColumn('categories', 'user_id', 'user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  ensureColumn('environments', 'user_id', 'user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  ensureColumn('site_urls', 'user_id', 'user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
}

export function bootstrapSqliteSessions(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_disabled INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      max_age INTEGER NOT NULL DEFAULT 86400,
      expires_at INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_accessed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`)
}

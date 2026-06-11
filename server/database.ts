import Database from 'better-sqlite3'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import fs from 'fs'
import crypto from 'crypto'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 数据库文件路径
export const DB_PATH = join(process.cwd(), 'data', 'navigation.db')

// 检查数据库文件是否存在（纯文件检查，不触发 SQLite 初始化）
export function isDbFileExists(): boolean {
  return fs.existsSync(DB_PATH)
}

// 检查数据库是否已初始化（有用户数据）
export function isDbInitialized(): boolean {
  if (!isDbFileExists()) return false
  try {
    const result = queryOne<{ count: number }>('SELECT COUNT(*) as count FROM users')
    return (result?.count || 0) > 0
  } catch {
    return false
  }
}

// 确保数据目录存在
const dataDir = join(process.cwd(), 'data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

// 数据库连接变量
let db: Database.Database | null = null
let isInitialized = false

// 密码哈希工具函数
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':')
  if (!salt || !hash) return false
  const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex')
  return hash === verifyHash
}

// 创建数据库连接
function createDatabaseConnection(): Database.Database {
  const connection = new Database(DB_PATH)
  
  // 启用 WAL 模式以提高性能
  connection.pragma('journal_mode = WAL')
  
  // 设置超时时间
  connection.pragma('busy_timeout = 5000')
  
  return connection
}

// 初始化数据库（仅由 setup API 或第一次查询时调用）
export function initializeDb() {
  if (isInitialized && db) return
  
  db = createDatabaseConnection()
  isInitialized = true  // 先设置标志，防止 initializeDatabase 中的 queryAll 触发递归
  initializeDatabase()
  
  if (!isDbFileExists()) {
    console.log('[DB] 新数据库已创建，等待引导页初始化')
  }
}

// 获取数据库连接（自动延迟初始化）
function getDb(): Database.Database {
  if (!isInitialized || !db) {
    initializeDb()
  }
  return db!
}

// 创建表结构
function initializeDatabase() {
  if (!db) throw new Error('Database not initialized')
  
  // 启用外键支持
  db.pragma('foreign_keys = ON')

  // 创建用户表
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

  // 为现有数据库添加新字段（如果不存在）
  const userColumns = queryAll('PRAGMA table_info(users)')
  if (!userColumns.some((col: any) => col.name === 'is_disabled')) {
    db.exec('ALTER TABLE users ADD COLUMN is_disabled INTEGER NOT NULL DEFAULT 0')
  }
  if (!userColumns.some((col: any) => col.name === 'is_public')) {
    db.exec('ALTER TABLE users ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0')
  }
  if (!userColumns.some((col: any) => col.name === 'is_default')) {
    db.exec('ALTER TABLE users ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0')
  }

  // 创建分类表
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      user_id TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  // 创建环境表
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

  // 创建网站表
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

  // 创建系统设置表
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // 创建网站 URL 表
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

  // 创建索引以提高查询性能
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_site_urls_site_id ON site_urls(site_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_site_urls_environment_id ON site_urls(environment_id)`)
  
  // 检查并添加 user_id 列（处理旧数据库升级）
  const columns = queryAll('PRAGMA table_info(sites)')
  if (!columns.some((col: any) => col.name === 'user_id')) {
    db.exec('ALTER TABLE sites ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  }
  
  const catColumns = queryAll('PRAGMA table_info(categories)')
  if (!catColumns.some((col: any) => col.name === 'user_id')) {
    db.exec('ALTER TABLE categories ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  }
  
  const envColumns = queryAll('PRAGMA table_info(environments)')
  if (!envColumns.some((col: any) => col.name === 'user_id')) {
    db.exec('ALTER TABLE environments ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  }
  
  const urlColumns = queryAll('PRAGMA table_info(site_urls)')
  if (!urlColumns.some((col: any) => col.name === 'user_id')) {
    db.exec('ALTER TABLE site_urls ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE')
  }

  // 创建新表的索引
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sites_user_id ON sites(user_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_environments_user_id ON environments(user_id)`)

  // 不再自动创建默认管理员，由引导页(Setup)创建
}

// 注意：不再在模块加载时自动初始化数据库！
// 数据库改为延迟初始化，第一次数据库查询时自动创建，
// 或由引导页的 setup/init API 显式触发。

// 辅助函数：执行查询并返回所有结果
export function queryAll<T = any>(sql: string, params: any[] = []): T[] {
  const d = getDb()
  const stmt = d.prepare(sql)
  return stmt.all(...params) as T[]
}

// 辅助函数：执行查询并返回单个结果
export function queryOne<T = any>(sql: string, params: any[] = []): T | undefined {
  const d = getDb()
  const stmt = d.prepare(sql)
  return stmt.get(...params) as T | undefined
}

// 辅助函数：执行插入/更新/删除
export function execute(sql: string, params: any[] = []) {
  const d = getDb()
  const stmt = d.prepare(sql)
  return stmt.run(...params)
}

// 辅助函数：在事务中执行多个操作
export function transaction(fn: (...args: any[]) => void) {
  const d = getDb()
  return d.transaction(fn)
}

// 关闭数据库连接（用于优雅关闭）
export function closeDatabase() {
  if (db) {
    db.close()
  }
  db = null
  isInitialized = false
}

// 重新初始化数据库连接（用于备份/恢复后）
export function reinitializeDatabase() {
  closeDatabase()
  initializeDb()
}

export default db

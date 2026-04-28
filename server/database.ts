import Database from 'better-sqlite3'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import fs from 'fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 数据库文件路径
const DB_PATH = join(process.cwd(), 'data', 'navigation.db')

// 确保数据目录存在
const dataDir = join(process.cwd(), 'data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

// 数据库连接变量
let db: Database.Database | null = null

// 创建数据库连接
function createDatabaseConnection(): Database.Database {
  const connection = new Database(DB_PATH)
  
  // 启用 WAL 模式以提高性能
  connection.pragma('journal_mode = WAL')
  
  // 设置超时时间
  connection.pragma('busy_timeout = 5000')
  
  return connection
}

// 初始化数据库连接
function initDatabase() {
  db = createDatabaseConnection()
  initializeDatabase()
}

// 创建表结构
function initializeDatabase() {
  if (!db) throw new Error('Database not initialized')
  
  // 创建分类表
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `)

  // 创建环境表
  db.exec(`
    CREATE TABLE IF NOT EXISTS environments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      sort_order INTEGER NOT NULL DEFAULT 0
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
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )
  `)

  // 创建网站 URL 表
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_urls (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      environment_id TEXT NOT NULL,
      url TEXT NOT NULL,
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
      FOREIGN KEY (environment_id) REFERENCES environments(id) ON DELETE CASCADE
    )
  `)

  // 创建索引以提高查询性能
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_site_urls_site_id ON site_urls(site_id)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_site_urls_environment_id ON site_urls(environment_id)
  `)
}

// 初始化数据库
initDatabase()

// 辅助函数：执行查询并返回所有结果
export function queryAll<T = any>(sql: string, params: any[] = []): T[] {
  if (!db) throw new Error('Database not initialized')
  const stmt = db.prepare(sql)
  return stmt.all(...params) as T[]
}

// 辅助函数：执行查询并返回单个结果
export function queryOne<T = any>(sql: string, params: any[] = []): T | undefined {
  if (!db) throw new Error('Database not initialized')
  const stmt = db.prepare(sql)
  return stmt.get(...params) as T | undefined
}

// 辅助函数：执行插入/更新/删除
export function execute(sql: string, params: any[] = []) {
  if (!db) throw new Error('Database not initialized')
  const stmt = db.prepare(sql)
  return stmt.run(...params)
}

// 辅助函数：在事务中执行多个操作
export function transaction(fn: (...args: any[]) => void) {
  if (!db) throw new Error('Database not initialized')
  return db.transaction(fn)
}

// 关闭数据库连接（用于优雅关闭）
export function closeDatabase() {
  if (db) {
    db.close()
  }
  db = null
}

// 重新初始化数据库连接（用于备份/恢复后）
export function reinitializeDatabase() {
  closeDatabase()
  initDatabase()
}

export default db

import Database from 'better-sqlite3'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import fs from 'fs'
import crypto from 'crypto'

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

// 初始化数据库连接
function initDatabase() {
  db = createDatabaseConnection()
  initializeDatabase()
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

  // 数据迁移：如果 users 表为空，创建默认管理员并迁移现有数据
  const userCount = queryOne<{ count: number }>('SELECT COUNT(*) as count FROM users')?.count || 0
  if (userCount === 0) {
    const adminId = 'admin-' + Date.now()
    const defaultPassword = hashPassword('password')
    execute('INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)', 
      [adminId, 'admin', defaultPassword, 'admin'])
    
    // 迁移现有数据到默认管理员
    execute('UPDATE sites SET user_id = ? WHERE user_id IS NULL', [adminId])
    execute('UPDATE categories SET user_id = ? WHERE user_id IS NULL', [adminId])
    execute('UPDATE environments SET user_id = ? WHERE user_id IS NULL', [adminId])
    execute('UPDATE site_urls SET user_id = ? WHERE user_id IS NULL', [adminId])
  }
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

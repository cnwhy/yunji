import Database from 'better-sqlite3'
import { join } from 'path'
import fs from 'fs'

// Session 数据库文件路径（独立于主数据库）
const SESSION_DB_PATH = join(process.cwd(), 'data', 'sessions.db')

// 确保数据目录存在
const dataDir = join(process.cwd(), 'data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

// 数据库连接变量
let sessionDb: Database.Database | null = null

/**
 * 创建 Session 数据库连接
 */
function createSessionDatabaseConnection(): Database.Database {
  const connection = new Database(SESSION_DB_PATH)
  
  // 启用 WAL 模式以提高性能
  connection.pragma('journal_mode = WAL')
  
  // 设置超时时间
  connection.pragma('busy_timeout = 5000')
  
  return connection
}

/**
 * 初始化 Session 数据库
 */
function initSessionDatabase() {
  sessionDb = createSessionDatabaseConnection()
  
  // 创建 sessions 表
  sessionDb.exec(`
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
  
  // 创建索引以提高查询性能
  sessionDb.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`)
  sessionDb.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`)
  
  console.log('[Session DB] Initialized successfully')
}

/**
 * 获取 Session 数据库实例
 */
function getSessionDb(): Database.Database {
  if (!sessionDb) {
    initSessionDatabase()
  }
  return sessionDb!
}

/**
 * 执行查询并返回所有结果
 */
export function sessionQueryAll<T = any>(sql: string, params: any[] = []): T[] {
  const db = getSessionDb()
  const stmt = db.prepare(sql)
  return stmt.all(...params) as T[]
}

/**
 * 执行查询并返回单个结果
 */
export function sessionQueryOne<T = any>(sql: string, params: any[] = []): T | undefined {
  const db = getSessionDb()
  const stmt = db.prepare(sql)
  return stmt.get(...params) as T | undefined
}

/**
 * 执行插入/更新/删除
 */
export function sessionExecute(sql: string, params: any[] = []) {
  const db = getSessionDb()
  const stmt = db.prepare(sql)
  return stmt.run(...params)
}

/**
 * 在事务中执行多个操作
 */
export function sessionTransaction(fn: (...args: any[]) => void) {
  const db = getSessionDb()
  return db.transaction(fn)
}

/**
 * 关闭 Session 数据库连接
 */
export function closeSessionDatabase() {
  if (sessionDb) {
    sessionDb.close()
    sessionDb = null
    console.log('[Session DB] Connection closed')
  }
}

/**
 * 重新初始化 Session 数据库连接
 */
export function reinitializeSessionDatabase() {
  closeSessionDatabase()
  initSessionDatabase()
}

// 自动初始化
initSessionDatabase()

export default sessionDb
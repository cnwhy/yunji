import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import postgres from 'postgres'
import { drizzle as drizzleSqlite } from 'drizzle-orm/better-sqlite3'
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { count } from 'drizzle-orm'
import * as sqliteSchema from './schema/sqlite'
import * as pgSchema from './schema/pg'
import { users } from './schema'
import { bootstrapSqlite, bootstrapSqliteSessions } from './bootstrap/sqlite'
import { bootstrapPostgres } from './bootstrap/pg'
import { dialect, resolveDialect, type Dialect } from './dialect'

export { resolveDialect }
export type { Dialect }
export { dialect }

/**
 * 数据库客户端（方言抽象层）
 *
 * 支持两种运行模式，通过环境变量选择：
 * - sqlite（默认）：本地文件 data/navigation.db + data/sessions.db，零配置
 * - postgres：连接 PostgreSQL / Supabase，需要 DATABASE_URL
 *
 * 类型约定：所有仓储代码统一以 SQLite schema 的类型编写（MainDb），
 * Postgres 实例在运行时通过 cast 接入 —— 两种方言的查询构造器 API 兼容。
 */

export type MainDb = BetterSQLite3Database<typeof sqliteSchema>

export const DB_DIR = path.join(process.cwd(), 'data')
export const MAIN_DB_PATH = process.env.DB_FILE_PATH || path.join(DB_DIR, 'navigation.db')
export const SESSION_DB_PATH = process.env.SESSION_DB_FILE_PATH || path.join(DB_DIR, 'sessions.db')

// ---------------------------------------------------------------------------
// SQLite 连接（主库 + Session 库）
// ---------------------------------------------------------------------------

interface SqliteState {
  raw: Database.Database
  db: MainDb
}

let sqliteMain: SqliteState | null = null
let sqliteSessions: SqliteState | null = null

function createSqliteConnection(dbPath: string): Database.Database {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const connection = new Database(dbPath)
  connection.pragma('journal_mode = WAL')
  connection.pragma('busy_timeout = 5000')
  return connection
}

function createSqliteMain(): SqliteState {
  const raw = createSqliteConnection(MAIN_DB_PATH)
  bootstrapSqlite(raw)
  const db = drizzleSqlite(raw, { schema: sqliteSchema })
  return { raw, db }
}

function createSqliteSessions(): SqliteState {
  const raw = createSqliteConnection(SESSION_DB_PATH)
  bootstrapSqliteSessions(raw)
  const db = drizzleSqlite(raw, { schema: sqliteSchema })
  return { raw, db }
}

function getSqliteMainRaw(): Database.Database {
  if (!sqliteMain) sqliteMain = createSqliteMain()
  return sqliteMain.raw
}

function closeSqliteMain(): void {
  if (sqliteMain) {
    sqliteMain.raw.close()
    sqliteMain = null
  }
}

/** SQLite 专用：VACUUM INTO 导出数据库快照（备份下载用） */
export function vacuumIntoBackup(targetPath: string): void {
  if (dialect !== 'sqlite') {
    throw new Error('VACUUM INTO 仅支持 SQLite 模式，Postgres 请使用 JSON 备份')
  }
  const raw = getSqliteMainRaw()
  raw.prepare('VACUUM INTO ?').run(targetPath)
}

// ---------------------------------------------------------------------------
// Postgres 连接（Supabase / 自建）
// ---------------------------------------------------------------------------

let pgClient: postgres.Sql | null = null
let pgMainDb: MainDb | null = null
let pgMainPromise: Promise<MainDb> | null = null

function createPgClient(): postgres.Sql {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('Postgres 模式需要配置 DATABASE_URL（Supabase 可在项目设置的 Connect 中获取连接串）')
  }
  // Supabase Supavisor 事务模式（端口 6543）不支持预编译语句
  const isTransactionModePooler = /:6543(\/|$|\?)/.test(url)
  return postgres(url, {
    max: Number(process.env.PG_MAX_CONNECTIONS) || 10,
    prepare: !isTransactionModePooler,
    idle_timeout: 20,
    connect_timeout: 10
  })
}

async function createPgMain(): Promise<MainDb> {
  const client = createPgClient()
  await bootstrapPostgres(client)
  pgClient = client
  return drizzlePg(client, { schema: pgSchema }) as unknown as MainDb
}

// ---------------------------------------------------------------------------
// 统一入口（惰性初始化）
// ---------------------------------------------------------------------------

export function getMainDb(): Promise<MainDb> {
  if (dialect === 'sqlite') {
    if (!sqliteMain) sqliteMain = createSqliteMain()
    return Promise.resolve(sqliteMain.db)
  }
  if (pgMainDb) return Promise.resolve(pgMainDb)
  // 连接失败时清除缓存，下次调用重试，避免临时网络问题永久污染进程
  pgMainPromise ??= createPgMain()
    .then((db) => {
      pgMainDb = db
      return db
    })
    .catch((error) => {
      pgMainPromise = null
      throw error
    })
  return pgMainPromise
}

export async function getSessionDb(): Promise<MainDb> {
  if (dialect === 'postgres') {
    // Postgres 模式下 sessions 与主数据共用一个数据库
    return getMainDb()
  }
  if (!sqliteSessions) sqliteSessions = createSqliteSessions()
  return sqliteSessions.db
}

/**
 * 跨方言事务
 *
 * Postgres 使用 drizzle 原生事务；SQLite 因 better-sqlite3 不允许
 * async 事务回调，改为在共享连接上手动 BEGIN/COMMIT（仓储代码内部
 * 只 await 同步完成的 SQLite 操作，微任务间不会有其他请求插入，
 * 因此是安全的）。注意：SQLite 模式下事务回调内不要执行真正的
 * 异步 I/O（定时器、fetch 等），否则会破坏原子性。
 */
export async function runInTransaction<T>(fn: (tx: MainDb) => Promise<T>): Promise<T> {
  const db = await getMainDb()
  if (dialect === 'postgres') {
    return (db.transaction as unknown as (cb: (tx: MainDb) => Promise<T>) => Promise<T>)(fn)
  }
  const raw = getSqliteMainRaw()
  raw.exec('BEGIN')
  try {
    const result = await fn(db)
    raw.exec('COMMIT')
    return result
  } catch (error) {
    raw.exec('ROLLBACK')
    throw error
  }
}

// ---------------------------------------------------------------------------
// 初始化状态检查（引导页）
// ---------------------------------------------------------------------------

/** SQLite 模式下主库文件是否存在（不触发连接创建）；Postgres 恒为 true */
export function isDbFileExists(): boolean {
  if (dialect === 'postgres') return true
  return fs.existsSync(MAIN_DB_PATH)
}

/** 数据库是否已有用户数据（是否需要引导页初始化） */
export async function isDbInitialized(): Promise<boolean> {
  if (!isDbFileExists()) return false
  try {
    const db = await getMainDb()
    const [row] = await db.select({ count: count() }).from(users)
    return (row?.count || 0) > 0
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// 备份/恢复用的连接管理（仅 SQLite 文件替换场景）
// ---------------------------------------------------------------------------

export function closeMainDb(): void {
  if (dialect === 'postgres') return
  closeSqliteMain()
}

export async function reinitializeMainDb(): Promise<void> {
  if (dialect === 'postgres') return
  closeSqliteMain()
  await getMainDb()
}

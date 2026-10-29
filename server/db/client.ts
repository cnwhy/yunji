import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import postgres from 'postgres'
import { drizzle as drizzleSqlite } from 'drizzle-orm/better-sqlite3'
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { count } from 'drizzle-orm'
import type { H3Event } from 'h3'
import * as sqliteSchema from './schema/sqlite'
import * as pgSchema from './schema/pg'
import { users } from './schema'
import { bootstrapSqlite, bootstrapSqliteSessions } from './bootstrap/sqlite'
import { bootstrapPostgres } from './bootstrap/pg'
import {
  getDatabaseUrl,
  getDialect,
  getDriver,
  isHyperdriveDriver,
  isSqliteDriver,
  resolveDialect,
  resolveDriver
} from './dialect'
import type { DbDriver, Dialect } from './dialect'
import {
  getCloudflareExecutionContext,
  getCurrentEvent,
  getHyperdriveBinding,
  isCloudflareWorkerRuntime,
  readRuntimeVar
} from '../utils/runtime-env'

export { resolveDialect, resolveDriver, getDriver, getDialect, isHyperdriveDriver, isSqliteDriver }
export type { DbDriver, Dialect }

/**
 * 数据库客户端（多驱动抽象层）
 *
 * 三种运行模式，通过 DB_DRIVER 选择：
 * - sqlite（默认）：本地文件 data/navigation.db + data/sessions.db，零配置
 * - postgres：postgres.js 直连 PostgreSQL / Supabase，需要 DATABASE_URL
 * - hyperdrive：postgres.js + Workers Hyperdrive，连接串由 HYPERDRIVE binding 注入
 *
 * 连接生命周期约定：
 * - sqlite / postgres（Node、Docker）：进程级单例，行为与改造前完全一致
 * - Workers（hyperdrive，或 Workers 上误配 postgres）：请求级创建，请求结束（afterResponse）
 *   通过 ctx.waitUntil 关闭，绝不在模块作用域持有 socket
 *
 * 类型约定：所有仓储代码统一以 SQLite schema 的类型编写（MainDb），
 * Postgres 实例在运行时通过 cast 接入 —— 两种方言的查询构造器 API 兼容。
 */

export type MainDb = BetterSQLite3Database<typeof sqliteSchema>

// ---------------------------------------------------------------------------
// 路径/配置（惰性读取，避免模块加载期固化环境变量）
// ---------------------------------------------------------------------------

export function getDbDir(): string {
  return path.join(process.cwd(), 'data')
}

export function getMainDbPath(): string {
  return readRuntimeVar('DB_FILE_PATH') || path.join(getDbDir(), 'navigation.db')
}

export function getSessionDbPath(): string {
  return readRuntimeVar('SESSION_DB_FILE_PATH') || path.join(getDbDir(), 'sessions.db')
}

// ---------------------------------------------------------------------------
// SQLite 连接（主库 + Session 库）—— 进程级单例，仅 Node / Docker 使用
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
  const raw = createSqliteConnection(getMainDbPath())
  bootstrapSqlite(raw)
  const db = drizzleSqlite(raw, { schema: sqliteSchema })
  return { raw, db }
}

function createSqliteSessions(): SqliteState {
  const raw = createSqliteConnection(getSessionDbPath())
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
  if (!isSqliteDriver()) {
    throw new Error('VACUUM INTO 仅支持 SQLite 模式，Postgres 请使用 JSON 备份')
  }
  const raw = getSqliteMainRaw()
  raw.prepare('VACUUM INTO ?').run(targetPath)
}

// ---------------------------------------------------------------------------
// Postgres 连接（postgres.js：直连 / Hyperdrive）
// ---------------------------------------------------------------------------

interface PgState {
  client: postgres.Sql
  db: MainDb
}

function createPgClient(driver: DbDriver): postgres.Sql {
  if (driver === 'hyperdrive') {
    const hyperdrive = getHyperdriveBinding()
    if (!hyperdrive) {
      throw new Error(
        'hyperdrive 模式需要 Cloudflare Hyperdrive binding：请在 wrangler.jsonc 的 hyperdrive 段绑定 HYPERDRIVE，并设置 DB_DRIVER=hyperdrive'
      )
    }
    // Workers + Hyperdrive 官方硬约束：
    // max ≤ 5（Workers 单次调用并发外部连接上限 6）、fetch_types: false（省一次 pg_catalog 往返）、
    // prepare: true（Hyperdrive 池化下必须预编译，prepare:false 会间歇挂起）。
    return postgres(hyperdrive.connectionString, {
      max: 5,
      fetch_types: false,
      prepare: true,
      idle_timeout: 20,
      connect_timeout: 10
    })
  }

  const url = getDatabaseUrl()
  if (!url) {
    throw new Error('postgres 模式需要配置 DATABASE_URL（Supabase 可在项目设置的 Connect 中获取连接串）')
  }
  // 不再根据 6543 端口猜测 Supavisor 事务池模式：需要关闭预编译时显式设置 PG_PREPARE=false
  const prepare = readRuntimeVar('PG_PREPARE') !== 'false'
  const max = Number(readRuntimeVar('PG_MAX_CONNECTIONS')) || 10
  return postgres(url, {
    max,
    prepare,
    idle_timeout: 20,
    connect_timeout: 10
  })
}

/** 建表只需在每个 isolate 上执行一次（DDL 均为 IF NOT EXISTS，可重复执行） */
let pgBootstrap: Promise<void> | null = null

function ensurePgBootstrap(client: postgres.Sql): Promise<void> {
  if (!pgBootstrap) {
    pgBootstrap = bootstrapPostgres(client).catch((error) => {
      pgBootstrap = null
      throw error
    })
  }
  return pgBootstrap
}

async function createPgState(driver: DbDriver): Promise<PgState> {
  const client = createPgClient(driver)
  try {
    await ensurePgBootstrap(client)
  } catch (error) {
    void client.end({ timeout: 1 }).catch(() => {})
    throw error
  }
  const db = drizzlePg(client, { schema: pgSchema }) as unknown as MainDb
  return { client, db }
}

// 进程级单例（仅 Node / Docker 的 postgres 直连模式）
let pgProcessState: PgState | null = null
let pgProcessPending: Promise<PgState> | null = null

function getProcessPgState(driver: DbDriver): Promise<PgState> {
  if (pgProcessState) return Promise.resolve(pgProcessState)
  // 连接失败时清除缓存，下次调用重试，避免临时网络问题永久污染进程
  pgProcessPending ??= createPgState(driver)
    .then((state) => {
      pgProcessState = state
      return state
    })
    .catch((error) => {
      pgProcessPending = null
      throw error
    })
  return pgProcessPending
}

// 请求级状态（Workers）：挂在 event.context 上，随请求销毁
const REQUEST_DB_CONTEXT_KEY = '__yunji_request_db__'

interface RequestDbState {
  pending?: Promise<PgState>
  state?: PgState
}

function getRequestDbState(event: H3Event): RequestDbState {
  const context = event.context as unknown as Record<string, unknown>
  const existing = context[REQUEST_DB_CONTEXT_KEY] as RequestDbState | undefined
  if (existing) return existing
  const created: RequestDbState = {}
  context[REQUEST_DB_CONTEXT_KEY] = created
  return created
}

function getRequestPgState(driver: DbDriver, event: H3Event): Promise<PgState> {
  const state = getRequestDbState(event)
  if (state.state) return Promise.resolve(state.state)
  state.pending ??= createPgState(driver)
    .then((created) => {
      state.state = created
      return created
    })
    .catch((error) => {
      state.pending = undefined
      throw error
    })
  return state.pending
}

// 无请求上下文时（Cron / Queue / Workers 启动期）按 env 对象缓存，避免每次调用新建连接
const envScopedPgStates = new WeakMap<object, Promise<PgState>>()

function getEnvScopedPgState(driver: DbDriver): Promise<PgState> {
  const key = (globalThis as unknown as object) ?? {}
  const cached = envScopedPgStates.get(key)
  if (cached) return cached
  const pending = createPgState(driver).catch((error) => {
    envScopedPgStates.delete(key)
    throw error
  })
  envScopedPgStates.set(key, pending)
  return pending
}

/** 取 Postgres 连接状态：Workers 请求级，Node/Docker 进程级 */
function getPgState(driver: DbDriver): Promise<PgState> {
  if (driver === 'hyperdrive' || isCloudflareWorkerRuntime()) {
    const event = getCurrentEvent()
    if (event) return getRequestPgState(driver, event)
    return getEnvScopedPgState(driver)
  }
  return getProcessPgState(driver)
}

// ---------------------------------------------------------------------------
// 统一入口（惰性初始化）
// ---------------------------------------------------------------------------

export async function getMainDb(): Promise<MainDb> {
  const driver = getDriver()
  if (driver === 'sqlite') {
    if (!sqliteMain) sqliteMain = createSqliteMain()
    return sqliteMain.db
  }
  const state = await getPgState(driver)
  return state.db
}

export async function getSessionDb(): Promise<MainDb> {
  if (!isSqliteDriver()) {
    // Postgres / Hyperdrive 模式下 sessions 与主数据共用一个数据库
    return getMainDb()
  }
  if (!sqliteSessions) sqliteSessions = createSqliteSessions()
  return sqliteSessions.db
}

/**
 * 释放请求级数据库连接（Workers）
 *
 * 由 server/plugins/request-db.server.ts 在 afterResponse 钩子中调用：
 * 有 ctx.waitUntil 时交给 Workers 在响应后收尾，避免阻塞响应。
 */
export function disposeRequestDb(event?: H3Event): void {
  const target = event ?? getCurrentEvent()
  if (!target) return

  const context = target.context as unknown as Record<string, unknown>
  const state = context[REQUEST_DB_CONTEXT_KEY] as RequestDbState | undefined
  if (!state) return
  delete context[REQUEST_DB_CONTEXT_KEY]

  const pending = state.state ? Promise.resolve(state.state) : state.pending
  if (!pending) return

  const closing = pending
    .then((created) => created.client.end({ timeout: 1 }))
    .then(() => undefined)
    .catch(() => undefined)

  const executionContext = getCloudflareExecutionContext(target)
  if (executionContext) {
    try {
      executionContext.waitUntil(closing)
      return
    } catch {
      // ctx 已失效（如响应已完成），退化为后台释放
    }
  }
  void closing
}

/**
 * 跨方言事务
 *
 * Postgres（含 Hyperdrive）使用 drizzle 原生事务；SQLite 因 better-sqlite3 不允许
 * async 事务回调，改为在共享连接上手动 BEGIN/COMMIT（仓储代码内部
 * 只 await 同步完成的 SQLite 操作，微任务间不会有其他请求插入，
 * 因此是安全的）。注意：SQLite 模式下事务回调内不要执行真正的
 * 异步 I/O（定时器、fetch 等），否则会破坏原子性。
 */
export async function runInTransaction<T>(fn: (tx: MainDb) => Promise<T>): Promise<T> {
  const db = await getMainDb()
  if (!isSqliteDriver()) {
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

/** SQLite 模式下主库文件是否存在（不触发连接创建）；Postgres / Hyperdrive 恒为 true */
export function isDbFileExists(): boolean {
  if (!isSqliteDriver()) return true
  return fs.existsSync(getMainDbPath())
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
  if (!isSqliteDriver()) return
  closeSqliteMain()
}

export async function reinitializeMainDb(): Promise<void> {
  if (!isSqliteDriver()) return
  closeSqliteMain()
  await getMainDb()
}

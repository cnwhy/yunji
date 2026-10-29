import { readRuntimeVar } from '../utils/runtime-env'

/**
 * 数据库驱动/方言解析
 *
 * 三种运行模式，由 DB_DRIVER 选择：
 * - sqlite      better-sqlite3 本地文件（默认，本地/Docker 零配置）
 * - postgres    postgres.js 直连 PostgreSQL / Supabase
 * - hyperdrive  postgres.js + Workers Hyperdrive（连接串由 binding 注入，请求级客户端）
 *
 * 兼容旧配置：未设置 DB_DRIVER 时依次回退到 DB_TYPE、DATABASE_URL 协议判断。
 * 所有读取都在调用时进行（不做模块级缓存），保证 Workers 下能读到请求期注入的 binding/变量。
 */

export type Dialect = 'sqlite' | 'postgres'
export type DbDriver = 'sqlite' | 'postgres' | 'hyperdrive'

function normalizeDriver(value?: string): DbDriver | undefined {
  if (!value) return undefined
  switch (value.trim().toLowerCase()) {
    case 'sqlite':
    case 'sqlite3':
    case 'better-sqlite3':
      return 'sqlite'
    case 'postgres':
    case 'postgresql':
    case 'pg':
    case 'supabase':
      return 'postgres'
    case 'hyperdrive':
    case 'cf-hyperdrive':
    case 'cloudflare-hyperdrive':
      return 'hyperdrive'
    default:
      return undefined
  }
}

/** 解析当前驱动（DB_DRIVER → DB_TYPE → DATABASE_URL 协议 → sqlite） */
export function resolveDriver(): DbDriver {
  const explicit = normalizeDriver(readRuntimeVar('DB_DRIVER'))
  if (explicit) return explicit

  const legacy = normalizeDriver(readRuntimeVar('DB_TYPE'))
  if (legacy) return legacy

  const url = readRuntimeVar('DATABASE_URL')
  if (url && /^postgres(ql)?:\/\//i.test(url)) return 'postgres'

  return 'sqlite'
}

/** 解析当前方言（驱动 → 方言） */
export function resolveDialect(): Dialect {
  return resolveDriver() === 'sqlite' ? 'sqlite' : 'postgres'
}

/** 当前驱动 */
export function getDriver(): DbDriver {
  return resolveDriver()
}

/** 当前方言 */
export function getDialect(): Dialect {
  return resolveDialect()
}

/** 是否本地 SQLite 模式 */
export function isSqliteDriver(): boolean {
  return resolveDriver() === 'sqlite'
}

/** 是否 PostgreSQL 方言（postgres 直连或 hyperdrive） */
export function isPostgresDialect(): boolean {
  return resolveDriver() !== 'sqlite'
}

/** 是否 Workers Hyperdrive 模式 */
export function isHyperdriveDriver(): boolean {
  return resolveDriver() === 'hyperdrive'
}

/** postgres 直连模式的连接串（hyperdrive 模式的连接串来自 binding，不读此项） */
export function getDatabaseUrl(): string | undefined {
  return readRuntimeVar('DATABASE_URL')
}

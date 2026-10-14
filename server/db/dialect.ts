export type Dialect = 'sqlite' | 'postgres'

/**
 * 数据库方言判定（仅依赖环境变量，供 client 与 schema 运行时选择使用）
 *
 * 规则：
 * 1. DB_TYPE 显式指定：sqlite | postgres / postgresql / supabase
 * 2. 否则根据 DATABASE_URL 是否为 postgres:// 协议自动判断
 * 3. 默认 sqlite（本地文件，零配置）
 */
export function resolveDialect(): Dialect {
  const type = process.env.DB_TYPE?.toLowerCase()
  if (type === 'postgres' || type === 'postgresql' || type === 'supabase') return 'postgres'
  if (type === 'sqlite') return 'sqlite'
  const url = process.env.DATABASE_URL
  if (url && /^postgres(ql)?:\/\//i.test(url)) return 'postgres'
  return 'sqlite'
}

export const dialect: Dialect = resolveDialect()

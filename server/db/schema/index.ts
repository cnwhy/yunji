import * as sqliteTables from './sqlite'
import * as pgTables from './pg'
import { dialect } from '../dialect'

/**
 * 运行时按方言导出表对象。
 *
 * 静态类型统一以 SQLite schema 为规范（见 server/db/client.ts 的说明），
 * Postgres 模式下运行时实际持有的是 pg 表对象 —— 类型断言只是让仓储代码
 * 可以用一套类型编写，运行时表对象与数据库实例的方言始终匹配。
 */

const tables = dialect === 'postgres' ? pgTables : sqliteTables

export const users = tables.users as typeof sqliteTables.users
export const categories = tables.categories as typeof sqliteTables.categories
export const environments = tables.environments as typeof sqliteTables.environments
export const sites = tables.sites as typeof sqliteTables.sites
export const siteUrls = tables.siteUrls as typeof sqliteTables.siteUrls
export const systemSettings = tables.systemSettings as typeof sqliteTables.systemSettings
export const sessions = tables.sessions as typeof sqliteTables.sessions

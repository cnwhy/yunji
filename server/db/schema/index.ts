import * as sqliteTables from './sqlite'
import * as pgTables from './pg'
import { getDialect } from '../dialect'

/**
 * 运行时按方言导出表对象（惰性解析）。
 *
 * 静态类型统一以 SQLite schema 为规范（见 server/db/client.ts 的说明），
 * Postgres 模式下运行时实际持有的是 pg 表对象 —— 类型断言只是让仓储代码
 * 可以用一套类型编写，运行时表对象与数据库实例的方言始终匹配。
 *
 * 为什么用惰性代理而不用模块级常量：
 * Workers 上模块加载期读不到部署期变量（process.env 可能尚未注入），若在
 * 模块初始化时就固定方言，会出现「驱动是 postgres、表对象却是 sqlite」的错配。
 * 代理把方言解析推迟到首次属性访问（即请求处理阶段），两种环境都安全。
 */

type SqliteTables = typeof sqliteTables

function currentTables(): SqliteTables {
  return getDialect() === 'postgres' ? (pgTables as unknown as SqliteTables) : sqliteTables
}

function lazyTable<K extends keyof SqliteTables>(name: K): SqliteTables[K] {
  const resolve = (): object => currentTables()[name] as unknown as object
  return new Proxy({} as SqliteTables[K], {
    get: (_target, prop) => Reflect.get(resolve(), prop),
    has: (_target, prop) => Reflect.has(resolve(), prop),
    ownKeys: () => Reflect.ownKeys(resolve()),
    getOwnPropertyDescriptor: (_target, prop) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(resolve(), prop)
      // Proxy 不变量：目标对象上不存在的属性必须声明为可配置
      return descriptor ? { ...descriptor, configurable: true } : undefined
    },
    getPrototypeOf: () => Reflect.getPrototypeOf(resolve())
  })
}

export const users = lazyTable('users')
export const categories = lazyTable('categories')
export const environments = lazyTable('environments')
export const sites = lazyTable('sites')
export const siteUrls = lazyTable('siteUrls')
export const systemSettings = lazyTable('systemSettings')
export const userSettings = lazyTable('userSettings')
export const sessions = lazyTable('sessions')

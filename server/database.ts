import { createClient } from '@libsql/client'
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

// 创建数据库连接
const db = createClient({
  url: `file:${DB_PATH}`
})

// 创建表结构
async function initializeDatabase() {
  // 创建分类表
  await db.execute(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `)

  // 创建环境表
  await db.execute(`
    CREATE TABLE IF NOT EXISTS environments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `)

  // 创建网站表
  await db.execute(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT DEFAULT '',
      category_id TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )
  `)

  // 创建网站URL表
  await db.execute(`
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
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id)
  `)
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_site_urls_site_id ON site_urls(site_id)
  `)
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_site_urls_environment_id ON site_urls(environment_id)
  `)
}

// 初始化数据库
initializeDatabase().catch(console.error)

export default db

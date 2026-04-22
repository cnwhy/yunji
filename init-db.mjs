import Database from 'better-sqlite3'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 数据库文件路径
const DB_PATH = join(__dirname, 'data', 'navigation.db')

// 确保数据目录存在
const dataDir = join(__dirname, 'data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

// 创建数据库连接
const db = new Database(DB_PATH)

function initializeData() {
  console.log('初始化数据库...')
  
  // 检查是否已有数据
  const categoriesCount = db.prepare('SELECT COUNT(*) as count FROM categories').get()
  
  if (categoriesCount.count > 0) {
    console.log('数据库已有数据，跳过初始化')
    return
  }
  
  console.log('创建初始数据...')
  
  // 创建默认环境
  const environments = [
    { id: 'env-dev', name: '开发', color: '#10b981', sort_order: 100 },
    { id: 'env-test', name: '测试', color: '#f59e0b', sort_order: 200 },
    { id: 'env-prod', name: '生产', color: '#ef4444', sort_order: 300 }
  ]
  
  const insertEnv = db.prepare('INSERT INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)')
  for (const env of environments) {
    insertEnv.run(env.id, env.name, env.color, env.sort_order)
  }
  
  // 创建默认分类
  const categories = [
    { id: 'cat-common', name: '常用工具', sort_order: 100 },
    { id: 'cat-dev', name: '开发资源', sort_order: 200 },
    { id: 'cat-docs', name: '文档资料', sort_order: 300 }
  ]
  
  const insertCat = db.prepare('INSERT INTO categories (id, name, sort_order) VALUES (?, ?, ?)')
  for (const cat of categories) {
    insertCat.run(cat.id, cat.name, cat.sort_order)
  }
  
  console.log('✅ 初始化完成！')
  console.log('创建了:')
  console.log(`  - ${environments.length} 个环境`)
  console.log(`  - ${categories.length} 个分类`)
}

initializeData()

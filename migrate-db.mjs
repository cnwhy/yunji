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

function migrateDatabase() {
  console.log('检查数据库迁移...')
  
  try {
    // 检查 sites 表是否有 remark 字段
    const tableInfo = db.prepare("PRAGMA table_info(sites)").all()
    const hasRemark = tableInfo.some(col => col.name === 'remark')
    
    if (!hasRemark) {
      console.log('添加 remark 字段到 sites 表...')
      db.exec('ALTER TABLE sites ADD COLUMN remark TEXT DEFAULT ""')
      console.log('✅ remark 字段添加成功！')
    } else {
      console.log('✅ remark 字段已存在，无需迁移')
    }
  } catch (error) {
    console.error('❌ 迁移失败:', error.message)
    process.exit(1)
  }
}

migrateDatabase()

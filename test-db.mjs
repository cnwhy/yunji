import Database from 'better-sqlite3'
import { join } from 'path'

const DB_PATH = process.env.DB_FILE_PATH || join(process.cwd(), 'data', 'navigation.db')

async function testDatabase() {
  console.log('🧪 测试数据库连接...\n')

  if (process.env.DB_TYPE === 'postgres' || /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL || '')) {
    console.log('当前为 Postgres 模式（DATABASE_URL 已配置）。')
    console.log('本脚本仅诊断 SQLite 本地文件；Postgres 连接请通过启动应用访问 /api/setup/status 验证。')
    return
  }

  const db = new Database(DB_PATH)

  try {
    // 测试表是否存在
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()

    console.log('✅ 数据库连接成功')
    console.log('📋 现有表:')
    tables.forEach(row => {
      console.log(`   - ${row.name}`)
    })

    // 测试分类表
    const categoriesCount = db.prepare('SELECT COUNT(*) as count FROM categories').get()
    console.log(`\n📁 分类数量: ${categoriesCount?.count || 0}`)

    // 测试环境表
    const environmentsCount = db.prepare('SELECT COUNT(*) as count FROM environments').get()
    console.log(`🌍 环境数量: ${environmentsCount?.count || 0}`)

    // 测试网站表
    const sitesCount = db.prepare('SELECT COUNT(*) as count FROM sites').get()
    console.log(`🔗 网站数量: ${sitesCount?.count || 0}`)

    console.log('\n✅ 所有测试通过！数据库工作正常。')
  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  } finally {
    db.close()
  }
}

testDatabase()

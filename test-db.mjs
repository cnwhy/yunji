import { queryAll, queryOne } from './server/database.ts'

async function testDatabase() {
  console.log('🧪 测试 SQLite 数据库连接...\n')
  
  try {
    // 测试表是否存在
    const tables = queryAll("SELECT name FROM sqlite_master WHERE type='table'")
    
    console.log('✅ 数据库连接成功')
    console.log('📋 现有表:')
    tables.forEach(row => {
      console.log(`   - ${row.name}`)
    })
    
    // 测试分类表
    const categoriesCount = queryOne('SELECT COUNT(*) as count FROM categories')
    console.log(`\n📁 分类数量: ${categoriesCount?.count || 0}`)
    
    // 测试环境表
    const environmentsCount = queryOne('SELECT COUNT(*) as count FROM environments')
    console.log(`🌍 环境数量: ${environmentsCount?.count || 0}`)
    
    // 测试网站表
    const sitesCount = queryOne('SELECT COUNT(*) as count FROM sites')
    console.log(`🔗 网站数量: ${sitesCount?.count || 0}`)
    
    console.log('\n✅ 所有测试通过！数据库工作正常。')
    
  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  }
}

testDatabase()

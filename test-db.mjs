import db from './server/database.js'

async function testDatabase() {
  console.log('🧪 测试 SQLite 数据库连接...\n')
  
  try {
    // 测试表是否存在
    const tables = await db.execute({
      sql: "SELECT name FROM sqlite_master WHERE type='table'",
      args: []
    })
    
    console.log('✅ 数据库连接成功')
    console.log('📋 现有表:')
    tables.rows.forEach(row => {
      console.log(`   - ${row.name}`)
    })
    
    // 测试分类表
    const categories = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM categories',
      args: []
    })
    console.log(`\n📁 分类数量: ${categories.rows[0].count}`)
    
    // 测试环境表
    const environments = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM environments',
      args: []
    })
    console.log(`🌍 环境数量: ${environments.rows[0].count}`)
    
    // 测试网站表
    const sites = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM sites',
      args: []
    })
    console.log(`🔗 网站数量: ${sites.rows[0].count}`)
    
    console.log('\n✅ 所有测试通过！数据库工作正常。')
    
  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  }
}

testDatabase()

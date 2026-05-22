import { execute, queryOne, hashPassword } from './server/database.ts'

function initializeData() {
  console.log('初始化数据库...')
  
  // 检查是否已有数据
  const categoriesCount = queryOne('SELECT COUNT(*) as count FROM categories')
  
  if (categoriesCount?.count > 0) {
    console.log('数据库已有数据，跳过初始化')
    return
  }
  
  console.log('创建初始数据...')
  
  // 创建默认管理员
  const adminId = 'admin-init-' + Date.now()
  const defaultPassword = hashPassword('password')
  execute('INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)', 
    [adminId, 'admin', defaultPassword, 'admin'])
  
  // 创建默认环境
  const environments = [
    { id: 'env-dev', name: '开发', color: '#10b981', sort_order: 100 },
    { id: 'env-test', name: '测试', color: '#f59e0b', sort_order: 200 },
    { id: 'env-prod', name: '生产', color: '#ef4444', sort_order: 300 }
  ]
  
  for (const env of environments) {
    execute('INSERT INTO environments (id, name, color, sort_order, user_id) VALUES (?, ?, ?, ?, ?)', 
      [env.id, env.name, env.color, env.sort_order, adminId])
  }
  
  // 创建默认分类
  const categories = [
    { id: 'cat-common', name: '常用工具', sort_order: 100 },
    { id: 'cat-dev', name: '开发资源', sort_order: 200 },
    { id: 'cat-docs', name: '文档资料', sort_order: 300 }
  ]
  
  for (const cat of categories) {
    execute('INSERT INTO categories (id, name, sort_order, user_id) VALUES (?, ?, ?, ?)', 
      [cat.id, cat.name, cat.sort_order, adminId])
  }
  
  console.log('✅ 初始化完成！')
  console.log('创建了:')
  console.log(`  - ${environments.length} 个环境`)
  console.log(`  - ${categories.length} 个分类`)
}

initializeData()

import { defineEventHandler, readBody } from 'h3'
import { queryOne, execute, hashPassword, transaction } from '#server/database'
import { createSession } from '#server/utils'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    return { error: 'Method not allowed' }
  }

  const body = await readBody(event)
  const { username, password } = body

  // 参数验证
  if (!username || !username.trim()) {
    return { error: '管理员用户名不能为空' }
  }
  if (!password || password.length < 6) {
    return { error: '密码长度不能少于6位' }
  }
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(username.trim())) {
    return { error: '用户名仅支持中文、英文、数字和下划线，长度2-20位' }
  }

  // 检查是否已初始化（防止重复初始化）
  const userCount = queryOne<{ count: number }>('SELECT COUNT(*) as count FROM users')?.count || 0
  if (userCount > 0) {
    return { error: '系统已初始化，不能重复操作' }
  }

  try {
    // 在事务中执行初始化
    transaction(() => {
      // 创建管理员用户
      const adminId = crypto.randomUUID()
      const passwordHash = hashPassword(password)
      execute(
        'INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)',
        [adminId, username.trim(), passwordHash, 'admin']
      )

      // 将旧数据（user_id 为 NULL）归到新创建的管理员名下
      // 这样旧版本数据库中的已有数据在初始化后也能被新管理员访问
      execute('UPDATE categories SET user_id = ? WHERE user_id IS NULL', [adminId])
      execute('UPDATE environments SET user_id = ? WHERE user_id IS NULL', [adminId])
      execute('UPDATE sites SET user_id = ? WHERE user_id IS NULL', [adminId])
      execute('UPDATE site_urls SET user_id = ? WHERE user_id IS NULL', [adminId])

      // 检查是否有旧的环境/分类数据
      const existingEnvCount = queryOne<{ count: number }>('SELECT COUNT(*) as count FROM environments')?.count || 0
      const existingCatCount = queryOne<{ count: number }>('SELECT COUNT(*) as count FROM categories')?.count || 0

      // 只有在没有旧数据时才创建默认环境和分类
      if (existingEnvCount === 0) {
        const environments = [
          { id: crypto.randomUUID(), name: '内网', color: '#10b981', sort_order: 100 },
          { id: crypto.randomUUID(), name: '外网', color: '#f59e0b', sort_order: 200 }
        ]
        for (const env of environments) {
          execute(
            'INSERT INTO environments (id, name, color, sort_order, user_id) VALUES (?, ?, ?, ?, ?)',
            [env.id, env.name, env.color, env.sort_order, adminId]
          )
        }
      }

      if (existingCatCount === 0) {
        const categories = [
          { id: crypto.randomUUID(), name: '常用工具', sort_order: 100 },
          { id: crypto.randomUUID(), name: '开发资源', sort_order: 200 },
          { id: crypto.randomUUID(), name: '文档资料', sort_order: 300 }
        ]
        for (const cat of categories) {
          execute(
            'INSERT INTO categories (id, name, sort_order, user_id) VALUES (?, ?, ?, ?)',
            [cat.id, cat.name, cat.sort_order, adminId]
          )
        }
      }
    })()

    // 初始化成功后自动登录
    const isDev = process.env.NODE_ENV === 'development'
    const defaultMaxAge = isDev ? 60 : 24 * 60 * 60
    const maxAge = 30 * 24 * 60 * 60 // 保持登录30天

    // 重新获取用户信息
    const admin = queryOne<any>('SELECT id, username, role FROM users WHERE username = ?', [username.trim()])

    if (admin) {
      createSession(event, {
        id: admin.id,
        username: admin.username,
        role: admin.role
      }, maxAge)
    }

    return {
      success: true,
      message: '初始化成功',
      user: admin ? {
        id: admin.id,
        username: admin.username,
        role: admin.role
      } : null
    }
  } catch (error: any) {
    console.error('[Setup] 初始化失败:', error)
    return { error: '初始化失败: ' + (error.message || '未知错误') }
  }
})

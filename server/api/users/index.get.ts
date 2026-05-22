import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'
import { requireAdmin } from '../../utils/auth'

export default defineEventHandler((event) => {
  try {
    // 验证管理员权限
    const admin = requireAdmin(event)

    // 获取所有用户（不返回密码哈希）
    const users = queryAll(`
      SELECT id, username, role, is_disabled, is_public, is_default, created_at
      FROM users
      ORDER BY created_at DESC
    `)

    return { users }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `获取用户列表失败: ${error.message}`
    })
  }
})

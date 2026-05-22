import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'

export default defineEventHandler((event) => {
  try {
    // 获取所有启用的公开用户（按是否默认降序排列，再按创建时间升序排列）
    const users = queryAll(`
      SELECT id, username, is_default
      FROM users
      WHERE is_public = 1 AND is_disabled = 0
      ORDER BY is_default DESC, created_at ASC
    `)

    return { users }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `获取公开用户列表失败: ${error.message}`
    })
  }
})

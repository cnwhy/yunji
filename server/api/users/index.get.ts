import { defineEventHandler, createError } from 'h3'
import { listUsers } from '#server/db/repositories/users'
import { requireAdmin } from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    // 获取所有用户（不返回密码哈希）
    const users = await listUsers()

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

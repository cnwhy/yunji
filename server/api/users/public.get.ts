import { defineEventHandler, createError } from 'h3'
import { listPublicUsers } from '#server/db/repositories/users'

export default defineEventHandler(async () => {
  try {
    // 获取所有启用的公开用户（按是否默认降序排列，再按创建时间升序排列）
    const users = await listPublicUsers()
    return { users }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `获取公开空间列表失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError } from 'h3'
import { execute, queryOne } from '../../database'
import { requireAdmin, invalidateUserSessions } from '#server/utils'

export default defineEventHandler((event) => {
  try {
    // 验证管理员权限
    const admin = requireAdmin(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少用户 ID')

    // 不能删除自己
    if (id === admin.userId) {
      throw createError({
        statusCode: 403,
        message: '不能删除当前登录的用户'
      })
    }

    // 检查用户是否存在
    const user = queryOne('SELECT id FROM users WHERE id = ?', [id])
    if (!user) {
      throw createError({
        statusCode: 404,
        message: '用户不存在'
      })
    }

    // 删除用户
    execute('DELETE FROM users WHERE id = ?', [id])

    // 清除该用户的所有会话，防止已删除用户继续使用既有会话
    invalidateUserSessions(id)

    return { success: true }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `删除用户失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryOne } from '../../database'
import { requireAdmin, invalidateUserSessions } from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少用户 ID')

    // 检查用户是否存在
    const user = queryOne('SELECT id FROM users WHERE id = ?', [id])
    if (!user) {
      throw createError({
        statusCode: 404,
        message: '用户不存在'
      })
    }

    const body = await readBody(event)
    const { username, role, is_disabled, is_public, is_default } = body

    // 校验用户名
    if (username !== undefined) {
      const trimmedUsername = String(username).trim()
      if (!trimmedUsername) {
        throw createError({
          statusCode: 400,
          message: '用户名不能为空'
        })
      }
      const existing = queryOne('SELECT id FROM users WHERE username = ? AND id != ?', [trimmedUsername, id])
      if (existing) {
        throw createError({
          statusCode: 409,
          message: '用户名已存在'
        })
      }
    }

    // 校验角色
    if (role !== undefined && !['admin', 'user'].includes(role)) {
      throw createError({
        statusCode: 400,
        message: '无效的角色'
      })
    }

    // 防止唯一的管理员被降级
    if (role === 'user') {
      const targetUser = queryOne<any>('SELECT role FROM users WHERE id = ?', [id])
      if (targetUser?.role === 'admin') {
        const adminCount = queryOne<{ count: number }>(
          'SELECT COUNT(*) as count FROM users WHERE role = ?',
          ['admin']
        )?.count || 0
        if (adminCount <= 1) {
          throw createError({
            statusCode: 400,
            message: '不能降级唯一的管理员'
          })
        }
      }
    }

    // 如果设置为默认用户，先取消其他用户的默认状态
    if (is_default === 1) {
      execute('UPDATE users SET is_default = 0 WHERE id != ?', [id])
    }

    // 更新用户字段
    const updates: string[] = []
    const values: any[] = []

    if (username !== undefined) {
      updates.push('username = ?')
      values.push(String(username).trim())
    }

    if (role !== undefined) {
      updates.push('role = ?')
      values.push(role)
    }

    if (is_disabled !== undefined) {
      updates.push('is_disabled = ?')
      values.push(is_disabled ? 1 : 0)
    }

    if (is_public !== undefined) {
      updates.push('is_public = ?')
      values.push(is_public ? 1 : 0)
    }

    if (is_default !== undefined) {
      updates.push('is_default = ?')
      values.push(is_default ? 1 : 0)
    }

    if (updates.length === 0) {
      return { success: true }
    }

    values.push(id)
    execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values)

    // 修改用户名、角色或禁用状态后，使该用户的活跃会话失效
    // - 用户名/角色变化：强制重新登录以获取最新信息
    // - 禁用账户：立即踢下线，避免被禁用的用户继续使用既有会话
    if (username !== undefined || role !== undefined || is_disabled !== undefined) {
      invalidateUserSessions(id)
    }

    return { success: true }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `更新用户失败: ${error.message}`
    })
  }
})

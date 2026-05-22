import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryOne } from '../../database'
import { requireAdmin } from '../../utils/auth'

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
    const { is_disabled, is_public, is_default } = body

    // 如果设置为默认用户，先取消其他用户的默认状态
    if (is_default === 1) {
      execute('UPDATE users SET is_default = 0 WHERE id != ?', [id])
    }

    // 更新用户字段
    const updates: string[] = []
    const values: any[] = []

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

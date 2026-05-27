import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryOne, hashPassword, verifyPassword } from '#server/database'
import { requireAuth } from '#server/utils'
import { invalidateUserSessions } from '#server/utils/session-persistent'

export default defineEventHandler(async (event) => {
  try {
    // 验证用户权限
    const currentUser = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少用户 ID')

    // 检查用户是否存在
    const user = queryOne('SELECT id, username FROM users WHERE id = ?', [id])
    if (!user) {
      throw createError({
        statusCode: 404,
        message: '用户不存在'
      })
    }

    // 只有管理员或用户本人可以修改密码
    if (currentUser.role !== 'admin' && currentUser.userId !== id) {
      throw createError({
        statusCode: 403,
        message: '没有权限修改此用户的密码'
      })
    }

    const body = await readBody(event)
    const { oldPassword, newPassword } = body

    if (!newPassword || newPassword.trim() === '') {
      throw createError({
        statusCode: 400,
        message: '新密码不能为空'
      })
    }

    // 如果不是管理员且修改的是自己的密码，需要验证旧密码
    if (currentUser.role !== 'admin' && currentUser.userId === id) {
      if (!oldPassword || oldPassword.trim() === '') {
        throw createError({
          statusCode: 400,
          message: '请输入当前密码'
        })
      }

      // 获取用户的密码哈希进行验证
      const userData = queryOne('SELECT password_hash FROM users WHERE id = ?', [id])
      if (!userData || !verifyPassword(oldPassword, userData.password_hash)) {
        throw createError({
          statusCode: 401,
          message: '当前密码不正确'
        })
      }
    }

    // 更新密码
    const newPasswordHash = hashPassword(newPassword)
    execute('UPDATE users SET password_hash = ? WHERE id = ?', [newPasswordHash, id])

    // 清除该用户的所有 session，强制重新登录
    invalidateUserSessions(id)

    return { 
      success: true,
      message: '密码修改成功，请重新登录'
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `修改密码失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { getUserById, updatePasswordHash } from '#server/db/repositories/users'
import { hashPassword, verifyPassword } from '#server/utils/password'
import { requireAuth } from '#server/utils'
import { invalidateUserSessions } from '#server/utils/session-persistent'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    // 验证用户权限
    const currentUser = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingSpaceId'))

    // 检查用户是否存在
    const user = await getUserById(id)
    if (!user) {
      throw createError({
        statusCode: 404,
        message: tServer(event, 'server.users.spaceNotFound')
      })
    }

    // 只有管理员或用户本人可以修改密码
    if (currentUser.role !== 'admin' && currentUser.userId !== id) {
      throw createError({
        statusCode: 403,
        message: tServer(event, 'server.users.noPasswordPermission')
      })
    }

    const body = await readBody(event)
    const { oldPassword, newPassword } = body

    if (!newPassword || newPassword.trim() === '') {
      throw createError({
        statusCode: 400,
        message: tServer(event, 'server.users.newPasswordRequired')
      })
    }

    // 如果不是管理员且修改的是自己的密码，需要验证旧密码
    if (currentUser.role !== 'admin' && currentUser.userId === id) {
      if (!oldPassword || oldPassword.trim() === '') {
        throw createError({
          statusCode: 400,
          message: tServer(event, 'server.users.currentPasswordRequired')
        })
      }

      if (!verifyPassword(oldPassword, user.password_hash)) {
        throw createError({
          statusCode: 401,
          message: tServer(event, 'server.users.currentPasswordIncorrect')
        })
      }
    }

    // 更新密码
    const newPasswordHash = hashPassword(newPassword)
    await updatePasswordHash(id, newPasswordHash)

    // 清除该用户的所有 session，强制重新登录
    await invalidateUserSessions(id)

    return {
      success: true,
      message: tServer(event, 'server.users.passwordChanged')
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.users.passwordChangeFailed', { error: error.message })
    })
  }
})

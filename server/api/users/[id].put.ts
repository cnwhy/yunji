import { defineEventHandler, createError, readBody } from 'h3'
import {
  getUserById,
  usernameExists,
  countAdmins,
  updateUserFields,
  clearDefaultUsers,
  type UpdateUserFields
} from '#server/db/repositories/users'
import { requireAdmin, invalidateUserSessions, clearPublicUserCache } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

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

    const body = await readBody(event)
    const { username, role, is_disabled, is_public, is_default } = body

    // 校验用户名
    if (username !== undefined) {
      const trimmedUsername = String(username).trim()
      if (!trimmedUsername) {
        throw createError({
          statusCode: 400,
          message: tServer(event, 'server.users.spaceIdRequired')
        })
      }
      if (await usernameExists(trimmedUsername, id)) {
        throw createError({
          statusCode: 409,
          message: tServer(event, 'server.users.spaceIdExists')
        })
      }
    }

    // 校验角色
    if (role !== undefined && !['admin', 'user'].includes(role)) {
      throw createError({
        statusCode: 400,
        message: tServer(event, 'server.users.invalidRole')
      })
    }

    // 防止唯一的管理员被降级
    if (role === 'user') {
      if (user.role === 'admin') {
        const adminCount = await countAdmins()
        if (adminCount <= 1) {
          throw createError({
            statusCode: 400,
            message: tServer(event, 'server.users.cannotDowngradeMain')
          })
        }
      }
    }

    // 如果设置为默认用户，先取消其他用户的默认状态
    if (is_default === 1) {
      await clearDefaultUsers(id)
    }

    // 更新用户字段（只更新提供的字段）
    const updates: UpdateUserFields = {}

    if (username !== undefined) {
      updates.username = String(username).trim()
    }
    if (role !== undefined) {
      updates.role = role
    }
    if (is_disabled !== undefined) {
      updates.is_disabled = is_disabled ? 1 : 0
    }
    if (is_public !== undefined) {
      updates.is_public = is_public ? 1 : 0
    }
    if (is_default !== undefined) {
      updates.is_default = is_default ? 1 : 0
    }

    if (Object.keys(updates).length === 0) {
      return { success: true }
    }

    await updateUserFields(id, updates)
    clearPublicUserCache()

    // 修改用户名、角色或禁用状态后，使该用户的活跃会话失效
    // - 用户名/角色变化：强制重新登录以获取最新信息
    // - 禁用账户：立即踢下线，避免被禁用的用户继续使用既有会话
    if (username !== undefined || role !== undefined || is_disabled !== undefined) {
      await invalidateUserSessions(id)
    }

    return { success: true }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.users.updateFailed', { error: error.message })
    })
  }
})

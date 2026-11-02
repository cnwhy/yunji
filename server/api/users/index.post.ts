import { defineEventHandler, createError, readBody } from 'h3'
import {
  createUser,
  usernameExists,
  clearDefaultUsers
} from '#server/db/repositories/users'
import { hashPassword } from '#server/utils/password'
import { requireAdmin, clearPublicUserCache } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    const body = await readBody(event)
    const { username, password, role = 'user', is_public = 0, is_default = 0 } = body

    if (!username || !password) {
      throw createError({
        statusCode: 400,
        message: tServer(event, 'server.auth.usernamePasswordRequired')
      })
    }

    // 检查用户名是否已存在
    if (await usernameExists(username)) {
      throw createError({
        statusCode: 409,
        message: tServer(event, 'server.users.spaceIdExists')
      })
    }

    // 如果设置为默认用户，先取消其他用户的默认状态
    if (is_default === 1) {
      await clearDefaultUsers()
    }

    // 生成用户 ID
    const userId = `${username}-${Date.now()}`

    // 哈希密码
    const passwordHash = hashPassword(password)

    // 插入新用户
    await createUser({
      id: userId,
      username,
      password_hash: passwordHash,
      role,
      is_public: is_public ? 1 : 0,
      is_default: is_default ? 1 : 0
    })

    clearPublicUserCache()

    return {
      success: true,
      user: {
        id: userId,
        username,
        role,
        is_disabled: 0,
        is_public: is_public ? 1 : 0,
        is_default: is_default ? 1 : 0
      }
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.users.createFailed', { error: error.message })
    })
  }
})

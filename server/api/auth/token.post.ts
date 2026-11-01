import { defineEventHandler, readBody, createError } from 'h3'
import { getUserByUsername } from '#server/db/repositories/users'
import { getUserSettings } from '#server/db/repositories/settings'
import { verifyPassword } from '#server/utils/password'
import { createSession } from '#server/utils'

/**
 * 为浏览器扩展等非浏览器上下文签发会话：
 * 与 /api/auth/login 使用相同的账号校验，但把 sessionId 放在响应体里，
 * 供调用方通过 Authorization: Bearer 使用，不依赖 SameSite Cookie。
 */
export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    throw createError({ statusCode: 405, message: 'Method not allowed' })
  }

  const body = await readBody(event)
  const { username, password, keepLoggedIn } = body || {}

  if (!username || !password) {
    throw createError({ statusCode: 400, message: '空间ID和密码不能为空' })
  }

  const user = await getUserByUsername(String(username).trim())
  if (!user) {
    throw createError({ statusCode: 401, message: '空间ID或密码错误' })
  }
  if (user.is_disabled === 1) {
    throw createError({ statusCode: 403, message: '该空间已被禁用，请联系主空间' })
  }
  if (!verifyPassword(password, user.password_hash)) {
    throw createError({ statusCode: 401, message: '空间ID或密码错误' })
  }

  const isDev = process.env.NODE_ENV === 'development'
  const defaultMaxAge = isDev ? 60 : 24 * 60 * 60
  const maxAge = keepLoggedIn ? 30 * 24 * 60 * 60 : defaultMaxAge

  const sessionId = await createSession(
    event,
    {
      id: user.id,
      username: user.username,
      role: user.role as 'admin' | 'user',
      is_disabled: user.is_disabled || 0,
      is_public: user.is_public || 0,
      is_default: user.is_default || 0
    },
    maxAge
  )

  const settings = await getUserSettings(user.id)

  return {
    sessionId,
    maxAge,
    user: {
      id: user.id,
      username: user.username,
      role: user.role
    },
    siteName: settings.site_name || ''
  }
})

import { defineEventHandler, readBody, deleteCookie } from 'h3'
import { getUserByUsername } from '#server/db/repositories/users'
import { verifyPassword } from '#server/utils/password'
import { createSession } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    return { error: 'Method not allowed' }
  }

  const body = await readBody(event)
  const { username, password, keepLoggedIn } = body

  if (!username || !password) {
    return { error: tServer(event, 'server.auth.usernamePasswordRequired') }
  }

  // 查找用户
  const user = await getUserByUsername(username)

  // 检查用户是否被禁用
  if (user && user.is_disabled === 1) {
    return { error: tServer(event, 'server.auth.spaceDisabled') }
  }

  if (!user || !verifyPassword(password, user.password_hash)) {
    return { error: tServer(event, 'server.auth.invalidCredentials') }
  }

  // 根据 keepLoggedIn 参数设置 session 过期时间
  // 如果勾选"保持登录"，session 有效期为 30 天，否则为默认的 24 小时
  // 开发环境下默认为 1 分钟，方便测试
  const isDev = process.env.NODE_ENV === 'development'
  const defaultMaxAge = isDev ? 60 : 24 * 60 * 60 // 开发环境 1 分钟，生产环境 24 小时
  const maxAge = keepLoggedIn ? 30 * 24 * 60 * 60 : defaultMaxAge

  // 创建 Session
  await createSession(event, {
    id: user.id,
    username: user.username,
    role: user.role as 'admin' | 'user',
    is_disabled: user.is_disabled || 0,
    is_public: user.is_public || 0,
    is_default: user.is_default || 0
  }, maxAge)

  // 登录后清除公开账号选择，确保落到自己的账号
  deleteCookie(event, 'public_user_id', { path: '/' })

  return {
    success: true,
    user: {
      id: user.id,
      username: user.username,
      role: user.role
    }
  }
})

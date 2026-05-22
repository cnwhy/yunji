import { defineEventHandler, readBody, setCookie } from 'h3'
import { queryOne, hashPassword, verifyPassword } from '../../database'
import crypto from 'crypto'

// 使用 globalThis 确保在所�?auth API 中共享同一�?Session 存储
const sessions = (globalThis as any).__sessions || new Map()
if (!(globalThis as any).__sessions) {
  ;(globalThis as any).__sessions = sessions
}

export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    return { error: 'Method not allowed' }
  }

  const body = await readBody(event)
  const { username, password } = body

  if (!username || !password) {
    return { error: 'Username and password are required' }
  }

  // 查找用户
  const user = queryOne<any>('SELECT * FROM users WHERE username = ?', [username])
  
  // 检查用户是否被禁用
  if (user.is_disabled === 1) {
    return { error: '该账户已被禁用，请联系管理员' }
  }

  if (!user || !verifyPassword(password, user.password_hash)) {
    return { error: 'Invalid username or password' }
  }

  // 生成 Session ID
  const sessionId = crypto.randomBytes(16).toString('hex')
  
  // 存储 Session (设置 24 小时过期)
  sessions.set(sessionId, {
    userId: user.id,
    username: user.username,
    role: user.role,
    is_disabled: user.is_disabled || 0,
    is_public: user.is_public || 0,
    is_default: user.is_default || 0,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000
  })

  // 设置 Cookie
  setCookie(event, 'sessionid', sessionId, {
    httpOnly: true,
    path: '/',
    maxAge: 24 * 60 * 60, // 24 hours
    sameSite: 'lax'
  })

  return {
    success: true,
    user: {
      id: user.id,
      username: user.username,
      role: user.role
    }
  }
})

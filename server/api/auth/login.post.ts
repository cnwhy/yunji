import { defineEventHandler, readBody } from 'h3'
import { queryOne, verifyPassword } from '../../database'
import { createSession } from '../../utils/session'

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

  // 创建 Session
  createSession(event, {
    id: user.id,
    username: user.username,
    role: user.role,
    is_disabled: user.is_disabled || 0,
    is_public: user.is_public || 0,
    is_default: user.is_default || 0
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

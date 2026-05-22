import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryOne, hashPassword } from '../../database'
import { requireAdmin } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权�?
    requireAdmin(event)

    const body = await readBody(event)
    const { username, password, role = 'user', is_public = 0, is_default = 0 } = body

    if (!username || !password) {
      throw createError({
        statusCode: 400,
        message: '用户名和密码不能为空'
      })
    }

    // 检查用户名是否已存�?
    const existingUser = queryOne('SELECT id FROM users WHERE username = ?', [username])
    if (existingUser) {
      throw createError({
        statusCode: 409,
        message: '用户名已存在'
      })
    }

    // 如果设置为默认用户，先取消其他用户的默认状�?
    if (is_default === 1) {
      execute('UPDATE users SET is_default = 0')
    }

    // 生成用户 ID
    const userId = `${username}-${Date.now()}`
    
    // 哈希密码
    const passwordHash = hashPassword(password)

    // 插入新用�?
    execute(
      `INSERT INTO users (id, username, password_hash, role, is_disabled, is_public, is_default) 
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [userId, username, passwordHash, role, is_public ? 1 : 0, is_default ? 1 : 0]
    )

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
      message: `创建用户失败: ${error.message}`
    })
  }
})

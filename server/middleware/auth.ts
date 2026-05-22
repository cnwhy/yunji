import { defineEventHandler, getCookie, createError } from 'h3'
import { queryOne } from '../database'

// 确保 sessions 在 globalThis 上共享
const sessions = (globalThis as any).__sessions || new Map()
if (!(globalThis as any).__sessions) {
  ;(globalThis as any).__sessions = sessions
}

export interface AuthUser {
  userId: string
  username: string
  role: 'admin' | 'user'
  isLoggedIn: boolean  // 是否已登录
}

/**
 * 验证会话并返回用户信息
 */
function verifySession(event: any): AuthUser | null {
  const sessionId = getCookie(event, 'sessionid')
  
  if (!sessionId || !sessions.has(sessionId)) {
    return null
  }

  const session = sessions.get(sessionId)
  
  // 检查会话是否过期
  if (Date.now() > session.expiresAt) {
    sessions.delete(sessionId)
    return null
  }

  return {
    userId: session.userId,
    username: session.username,
    role: session.role,
    isLoggedIn: true
  }
}

/**
 * 获取默认公开用户（用于匿名访问）
 * 优先返回 is_default=1 的用户，否则返回第一个 is_public=1 的用户
 */
function getDefaultPublicUser(): AuthUser | null {
  try {
    // 先查找默认用户
    let user = queryOne<any>(
      'SELECT id, username, role FROM users WHERE is_public = 1 AND is_default = 1 AND is_disabled = 0 LIMIT 1'
    )
    
    // 如果没有默认用户，查找第一个公开用户
    if (!user) {
      user = queryOne<any>(
        'SELECT id, username, role FROM users WHERE is_public = 1 AND is_disabled = 0 ORDER BY created_at ASC LIMIT 1'
      )
    }
    
    if (!user) {
      return null
    }
    
    return {
      userId: user.id,
      username: user.username,
      role: user.role,
      isLoggedIn: false  // 匿名访问，未登录状态
    }
  } catch (error) {
    console.error('[Auth] Failed to get default public user:', error)
    return null
  }
}

/**
 * 获取用户手动选择的公开用户（从 cookie 中获取）
 */
function getSelectedPublicUser(event: any): AuthUser | null {
  const selectedPublicUserId = getCookie(event, 'public_user_id')
  if (selectedPublicUserId) {
    try {
      const user = queryOne<any>(
        'SELECT id, username, role FROM users WHERE id = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
        [selectedPublicUserId]
      )
      if (user) {
        return {
          userId: user.id,
          username: user.username,
          role: user.role,
          isLoggedIn: false
        }
      }
    } catch (error) {
      console.error('[Auth] Failed to get selected public user:', error)
    }
  }
  return null
}

/**
 * 全局认证中间件
 * 对所有 /api 路径（除了公开接口）进行认证检查
 * - GET 请求：允许匿名访问（使用公开用户）
 * - POST/PUT/DELETE 请求：必须登录
 */
export default defineEventHandler((event) => {
  const url = event.path
  const method = event.method?.toUpperCase() || 'GET'
  
  // 定义公开接口（不需要认证）
  const publicPaths = [
    '/api/auth/login',
    '/api/auth/me',
    '/api/auth/logout',
    '/api/users/public',
    '/api/iconify-proxy',
    '/api/icon-analyzer',
  ]

  let user = verifySession(event)
  if(!user) {
      // 优先获取手动选择的公开用户，没有则获取默认公开用户
      user = getSelectedPublicUser(event) || getDefaultPublicUser()
  }

  event.context.user = user
  
  // 如果是公开接口，跳过认证
  if (publicPaths.some(path => url.startsWith(path))) {
    return
  }

  // 对所有其他 API 请求进行认证检查
  if (url.startsWith('/api/')) {
    // 如果是读操作（GET），允许匿名访问
    if (!user) {
      
      // 如果仍然没有用户（没有公开用户），返回 401
      if (!user) {
        throw createError({
          statusCode: 401,
          statusMessage: 'Unauthorized',
          message: '请先登录'
        })
      }
    }

    // 如果是写操作（POST/PUT/DELETE），必须登录
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      if (!user.isLoggedIn) {
        throw createError({
          statusCode: 401,
          statusMessage: 'Unauthorized',
          message: '请先登录后再进行此操作'
        })
      }
      return
    }
  }
})

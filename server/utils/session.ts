import { getCookie, setCookie, deleteCookie, type H3Event } from 'h3'
import crypto from 'crypto'

/**
 * Session 数据接口
 */
export interface SessionData {
  userId: string
  username: string
  role: 'admin' | 'user'
  is_disabled: number
  is_public: number
  is_default: number
  expiresAt: number
}

/**
 * 认证用户接口
 */
export interface AuthUser {
  userId: string
  username: string
  role: 'admin' | 'user'
  isLoggedIn: boolean
}

/**
 * 获取全局 Sessions Map（单例）
 */
function getSessionsMap(): Map<string, SessionData> {
  if (!(globalThis as any).__sessions) {
    ;(globalThis as any).__sessions = new Map()
  }
  return (globalThis as any).__sessions as Map<string, SessionData>
}

/**
 * 创建 Session
 * @param event H3 事件对象
 * @param user 用户数据
 * @param maxAge 过期时间（秒），默认 24 小时
 * @returns sessionId
 */
export function createSession(
  event: H3Event,
  user: {
    id: string
    username: string
    role: 'admin' | 'user'
    is_disabled?: number
    is_public?: number
    is_default?: number
  },
  maxAge: number = 24 * 60 * 60
): string {
  const sessionId = crypto.randomBytes(16).toString('hex')
  const sessions = getSessionsMap()

  // 存储 Session
  sessions.set(sessionId, {
    userId: user.id,
    username: user.username,
    role: user.role,
    is_disabled: user.is_disabled || 0,
    is_public: user.is_public || 0,
    is_default: user.is_default || 0,
    expiresAt: Date.now() + maxAge * 1000
  })

  // 设置 Cookie
  setCookie(event, 'sessionid', sessionId, {
    httpOnly: true,
    path: '/',
    maxAge: maxAge,
    sameSite: 'lax'
  })

  return sessionId
}

/**
 * 验证 Session 并返回用户信息
 * @param event H3 事件对象
 * @returns AuthUser 或 null
 */
export function verifySession(event: H3Event): AuthUser | null {
  const sessionId = getCookie(event, 'sessionid')
  const sessions = getSessionsMap()

  if (!sessionId || !sessions.has(sessionId)) {
    return null
  }

  const session = sessions.get(sessionId)!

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
 * 删除 Session（登出）
 * @param event H3 事件对象
 */
export function destroySession(event: H3Event): void {
  const sessionId = getCookie(event, 'sessionid')
  const sessions = getSessionsMap()

  if (sessionId) {
    sessions.delete(sessionId)
    deleteCookie(event, 'sessionid', { path: '/' })
  }
}

/**
 * 清除所有 Sessions
 */
export function clearAllSessions(): void {
  const sessions = getSessionsMap()
  sessions.clear()
  console.log('[Session] All sessions cleared')
}

/**
 * 清理过期的 Sessions
 * @returns 清理的 session 数量
 */
export function cleanupExpiredSessions(): number {
  const sessions = getSessionsMap()
  let cleanedCount = 0
  const now = Date.now()

  for (const [sessionId, session] of sessions.entries()) {
    if (now > session.expiresAt) {
      sessions.delete(sessionId)
      cleanedCount++
    }
  }

  if (cleanedCount > 0) {
    console.log(`[Session] Cleaned up ${cleanedCount} expired sessions`)
  }

  return cleanedCount
}

/**
 * 获取活跃的 Session 数量
 */
export function getActiveSessionCount(): number {
  return getSessionsMap().size
}

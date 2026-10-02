import { getCookie, setCookie, deleteCookie, type H3Event } from 'h3'
import crypto from 'crypto'
import { sessionQueryOne, sessionExecute, sessionQueryAll } from '../session-database'

/**
 * Session 最后更新时间缓存 (sessionId -> lastUpdateTime)
 * 用于减少频繁的数据库更新
 */
const sessionUpdateCache = new Map<string, number>()

/**
 * 最小更新间隔(毫秒) - 只有超过这个时间才更新数据库
 * 默认 5 分钟,避免每次请求都写数据库
 */
const MIN_UPDATE_INTERVAL = 5 * 60 * 1000

/**
 * 是否仅在 HTTPS 下发送 Cookie
 * 仅在 COOKIE_SECURE=true 时启用，默认 false 内网应用一般没有 HTTPS
 */
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true' 

/**
 * Session 数据接口
 */
export interface SessionData {
  id: string
  user_id: string
  username: string
  role: 'admin' | 'user'
  is_disabled: number
  is_public: number
  is_default: number
  max_age: number
  expiresAt: number
  createdAt?: string
  lastAccessedAt?: string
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
 * 创建 Session（持久化到 SQLite）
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
  const now = Date.now()
  const expiresAt = now + maxAge * 1000

  // 存储 Session 到数据库
  sessionExecute(
    'INSERT INTO sessions (id, user_id, username, role, is_disabled, is_public, is_default, max_age, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      sessionId,
      user.id,
      user.username,
      user.role,
      user.is_disabled || 0,
      user.is_public || 0,
      user.is_default || 0,
      maxAge,
      expiresAt
    ]
  )

  // 设置 Cookie
  setCookie(event, 'sessionid', sessionId, {
    httpOnly: true,
    path: '/',
    maxAge: maxAge,
    sameSite: 'lax',
    secure: COOKIE_SECURE
  })

  console.log(`[Session] Created session: ${sessionId} for user: ${user.username}`)
  return sessionId
}

/**
 * 验证 Session 并返回用户信息（从 SQLite 读取）
 * @param event H3 事件对象
 * @returns AuthUser 或 null
 */
export function verifySession(event: H3Event): AuthUser | null {
  const sessionId = getCookie(event, 'sessionid')

  if (!sessionId) {
    return null
  }

  // 从数据库查询 Session
  const session = sessionQueryOne<SessionData>(
    'SELECT * FROM sessions WHERE id = ?',
    [sessionId]
  )

  if (!session) {
    return null
  }

  // 检查会话是否过期
  if (Date.now() > session.expiresAt) {
    // 删除过期 session
    sessionExecute('DELETE FROM sessions WHERE id = ?', [sessionId])
    console.log(`[Session] Expired session deleted: ${sessionId}`)
    return null
  }

  // 滑动过期优化：只在以下情况更新数据库
  // 1. 距离上次更新超过 MIN_UPDATE_INTERVAL (5分钟)
  // 2. 或者 Session 即将过期(剩余时间 < 20%)
  const now = Date.now()
  const lastUpdateTime = sessionUpdateCache.get(sessionId) || 0
  const timeSinceLastUpdate = now - lastUpdateTime
  const remainingTime = session.expiresAt - now
  const shouldUpdate = 
    timeSinceLastUpdate >= MIN_UPDATE_INTERVAL || 
    remainingTime < session.max_age * 1000 * 0.2 // 剩余时间不足 20%

  if (shouldUpdate) {
    const newExpiresAt = now + session.max_age * 1000
    sessionExecute(
      'UPDATE sessions SET expires_at = ?, last_accessed_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newExpiresAt, sessionId]
    )
    
    // 更新缓存
    sessionUpdateCache.set(sessionId, now)
    
    // 更新 Cookie 的过期时间
    setCookie(event, 'sessionid', sessionId, {
      httpOnly: true,
      path: '/',
      maxAge: session.max_age,
      sameSite: 'lax',
      secure: COOKIE_SECURE
    })
    
    console.log(`[Session] Extended session ${sessionId}, new expires at: ${new Date(newExpiresAt).toISOString()}`)
  }
  
  return {
    userId: session.user_id,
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

  if (sessionId) {
    sessionExecute('DELETE FROM sessions WHERE id = ?', [sessionId])
    // 清理缓存
    sessionUpdateCache.delete(sessionId)
    deleteCookie(event, 'sessionid', { path: '/' })
    console.log(`[Session] Destroyed session: ${sessionId}`)
  }
}

/**
 * 清除所有 Sessions
 */
export function clearAllSessions(): void {
  const count = sessionQueryOne<{ count: number }>('SELECT COUNT(*) as count FROM sessions')?.count || 0
  sessionExecute('DELETE FROM sessions')
  // 同时清理缓存
  sessionUpdateCache.clear()
  console.log(`[Session] All sessions cleared (${count} sessions removed)`)
}

/**
 * 清理过期的 Sessions
 * @returns 清理的 session 数量
 */
export function cleanupExpiredSessions(): number {
  const now = Date.now()
  
  // 先查询过期数量
  const expiredCount = sessionQueryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM sessions WHERE expires_at < ?',
    [now]
  )?.count || 0

  if (expiredCount > 0) {
    // 删除过期 session
    sessionExecute('DELETE FROM sessions WHERE expires_at < ?', [now])
    
    // 清理缓存中对应的记录
    for (const [sessionId] of sessionUpdateCache.entries()) {
      const session = getSessionById(sessionId)
      if (!session || session.expiresAt < now) {
        sessionUpdateCache.delete(sessionId)
      }
    }
    
    console.log(`[Session] Cleaned up ${expiredCount} expired sessions`)
  }

  return expiredCount
}

/**
 * 获取活跃的 Session 数量
 */
export function getActiveSessionCount(): number {
  const now = Date.now()
  const count = sessionQueryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM sessions WHERE expires_at > ?',
    [now]
  )?.count || 0
  return count
}

/**
 * 根据用户ID获取该用户的所有活跃 Session
 * @param userId 用户ID
 * @returns Session 列表
 */
export function getUserSessions(userId: string): SessionData[] {
  const now = Date.now()
  return sessionQueryAll<SessionData>(
    'SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC',
    [userId, now]
  )
}

/**
 * 使指定用户的所有 Session 失效（用于修改密码等场景）
 * @param userId 用户ID
 */
export function invalidateUserSessions(userId: string): void {
  const count = sessionQueryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM sessions WHERE user_id = ?',
    [userId]
  )?.count || 0
  
  sessionExecute('DELETE FROM sessions WHERE user_id = ?', [userId])
  
  // 清理该用户的缓存记录
  for (const [sessionId] of sessionUpdateCache.entries()) {
    const session = getSessionById(sessionId)
    if (!session || session.user_id === userId) {
      sessionUpdateCache.delete(sessionId)
    }
  }
  
  console.log(`[Session] Invalidated ${count} sessions for user: ${userId}`)
}

/**
 * 获取 Session 详细信息
 * @param sessionId Session ID
 * @returns SessionData 或 null
 */
export function getSessionById(sessionId: string): SessionData | null {
  return sessionQueryOne<SessionData>(
    'SELECT * FROM sessions WHERE id = ?',
    [sessionId]
  ) || null
}

/**
 * 延长 Session 过期时间
 * @param sessionId Session ID
 * @param additionalSeconds 额外延长的秒数
 */
export function extendSession(sessionId: string, additionalSeconds: number): boolean {
  const session = getSessionById(sessionId)
  
  if (!session) {
    return false
  }

  const newExpiresAt = session.expiresAt + additionalSeconds * 1000
  
  sessionExecute(
    'UPDATE sessions SET expires_at = ?, last_accessed_at = CURRENT_TIMESTAMP WHERE id = ?',
    [newExpiresAt, sessionId]
  )
  
  // 更新缓存
  sessionUpdateCache.set(sessionId, Date.now())
  
  console.log(`[Session] Extended session ${sessionId} by ${additionalSeconds}s`)
  return true
}

/**
 * 清理过期的缓存记录（防止内存泄漏）
 * 建议定期调用，例如每小时一次
 */
export function cleanupSessionCache(): void {
  const now = Date.now()
  let cleanedCount = 0
  
  for (const [sessionId, lastUpdateTime] of sessionUpdateCache.entries()) {
    // 如果超过 1 小时未更新，从缓存中移除
    if (now - lastUpdateTime > 60 * 60 * 1000) {
      sessionUpdateCache.delete(sessionId)
      cleanedCount++
    }
  }
  
  if (cleanedCount > 0) {
    console.log(`[Session] Cleaned up ${cleanedCount} stale cache entries`)
  }
}
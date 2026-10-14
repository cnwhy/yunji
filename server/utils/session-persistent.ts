import { getCookie, setCookie, deleteCookie, type H3Event } from 'h3'
import crypto from 'crypto'
import * as sessionsRepo from '#server/db/repositories/sessions'
import type { SessionRow } from '#server/db/repositories/sessions'

/**
 * Session 持久化（数据库无关）
 *
 * 底层通过 server/db 的 sessions 仓储访问数据库：
 * SQLite 模式使用独立的 data/sessions.db，Postgres 模式复用主库。
 */

/** Session 最后更新时间缓存 (sessionId -> lastUpdateTime)，减少频繁的数据库更新 */
const sessionUpdateCache = new Map<string, number>()

/** 最小更新间隔（毫秒），只有超过该时间才更新数据库 */
const MIN_UPDATE_INTERVAL = 5 * 60 * 1000

/** 仅在 COOKIE_SECURE=true 时启用（内网应用一般没有 HTTPS） */
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true'

export type SessionData = SessionRow

export interface AuthUser {
  userId: string
  username: string
  role: 'admin' | 'user'
  isLoggedIn: boolean
}

/**
 * 创建 Session（持久化到数据库）
 * @param maxAge 过期时间（秒），默认 24 小时
 */
export async function createSession(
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
): Promise<string> {
  const sessionId = crypto.randomBytes(16).toString('hex')
  const now = Date.now()
  const expiresAt = now + maxAge * 1000

  await sessionsRepo.insertSession({
    id: sessionId,
    user_id: user.id,
    username: user.username,
    role: user.role,
    is_disabled: user.is_disabled || 0,
    is_public: user.is_public || 0,
    is_default: user.is_default || 0,
    max_age: maxAge,
    expires_at: expiresAt
  })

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
 * 验证 Session 并返回登录身份
 */
export async function verifySession(event: H3Event): Promise<AuthUser | null> {
  const sessionId = getCookie(event, 'sessionid')
  if (!sessionId) {
    return null
  }

  const session = await sessionsRepo.getSessionById(sessionId)
  if (!session) {
    return null
  }

  // 检查会话是否过期
  if (Date.now() > session.expires_at) {
    await sessionsRepo.deleteSessionById(sessionId)
    console.log(`[Session] Expired session deleted: ${sessionId}`)
    return null
  }

  // 滑动过期优化：距离上次更新超过 5 分钟，或剩余时间不足 20% 时才写库
  const now = Date.now()
  const lastUpdateTime = sessionUpdateCache.get(sessionId) || 0
  const timeSinceLastUpdate = now - lastUpdateTime
  const remainingTime = session.expires_at - now
  const shouldUpdate =
    timeSinceLastUpdate >= MIN_UPDATE_INTERVAL ||
    remainingTime < session.max_age * 1000 * 0.2

  if (shouldUpdate) {
    const newExpiresAt = now + session.max_age * 1000
    await sessionsRepo.touchSession(sessionId, newExpiresAt)

    sessionUpdateCache.set(sessionId, now)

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
    role: session.role as AuthUser['role'],
    isLoggedIn: true
  }
}

/**
 * 删除 Session（登出）
 */
export async function destroySession(event: H3Event): Promise<void> {
  const sessionId = getCookie(event, 'sessionid')
  if (sessionId) {
    await sessionsRepo.deleteSessionById(sessionId)
    sessionUpdateCache.delete(sessionId)
    deleteCookie(event, 'sessionid', { path: '/' })
    console.log(`[Session] Destroyed session: ${sessionId}`)
  }
}

/** 清除所有 Sessions */
export async function clearAllSessions(): Promise<void> {
  const count = await sessionsRepo.countAllSessions()
  await sessionsRepo.clearAllSessions()
  sessionUpdateCache.clear()
  console.log(`[Session] All sessions cleared (${count} sessions removed)`)
}

/** 清理过期的 Sessions */
export async function cleanupExpiredSessions(): Promise<number> {
  const now = Date.now()
  const expiredCount = await sessionsRepo.countExpiredSessions(now)

  if (expiredCount > 0) {
    await sessionsRepo.deleteExpiredSessions(now)

    // 清理缓存中对应的记录
    for (const [sessionId] of sessionUpdateCache.entries()) {
      const session = await sessionsRepo.getSessionById(sessionId)
      if (!session || session.expires_at < now) {
        sessionUpdateCache.delete(sessionId)
      }
    }

    console.log(`[Session] Cleaned up ${expiredCount} expired sessions`)
  }

  return expiredCount
}

/** 获取活跃的 Session 数量 */
export async function getActiveSessionCount(): Promise<number> {
  return sessionsRepo.countActiveSessions(Date.now())
}

/** 获取指定用户的所有活跃 Session */
export async function getUserSessions(userId: string): Promise<SessionRow[]> {
  return sessionsRepo.listUserSessions(userId, Date.now())
}

/** 使指定用户的所有 Session 失效（修改密码/禁用等场景） */
export async function invalidateUserSessions(userId: string): Promise<void> {
  const count = await sessionsRepo.countUserSessions(userId)
  await sessionsRepo.deleteUserSessions(userId)

  for (const [sessionId] of sessionUpdateCache.entries()) {
    const session = await sessionsRepo.getSessionById(sessionId)
    if (!session || session.user_id === userId) {
      sessionUpdateCache.delete(sessionId)
    }
  }

  console.log(`[Session] Invalidated ${count} sessions for user: ${userId}`)
}

/** 获取 Session 详细信息 */
export async function getSessionById(sessionId: string): Promise<SessionRow | null> {
  return (await sessionsRepo.getSessionById(sessionId)) ?? null
}

/** 延长 Session 过期时间 */
export async function extendSession(sessionId: string, additionalSeconds: number): Promise<boolean> {
  const session = await sessionsRepo.getSessionById(sessionId)
  if (!session) {
    return false
  }

  const newExpiresAt = session.expires_at + additionalSeconds * 1000
  await sessionsRepo.touchSession(sessionId, newExpiresAt)
  sessionUpdateCache.set(sessionId, Date.now())

  console.log(`[Session] Extended session ${sessionId} by ${additionalSeconds}s`)
  return true
}

/** 清理过期的缓存记录（防止内存泄漏），建议定期调用 */
export function cleanupSessionCache(): void {
  const now = Date.now()
  let cleanedCount = 0

  for (const [sessionId, lastUpdateTime] of sessionUpdateCache.entries()) {
    if (now - lastUpdateTime > 60 * 60 * 1000) {
      sessionUpdateCache.delete(sessionId)
      cleanedCount++
    }
  }

  if (cleanedCount > 0) {
    console.log(`[Session] Cleaned up ${cleanedCount} stale cache entries`)
  }
}

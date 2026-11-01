import { getCookie, getRequestHeader, setCookie, deleteCookie, type H3Event } from 'h3'
import crypto from 'crypto'
import * as sessionsRepo from '#server/db/repositories/sessions'
import type { SessionRow } from '#server/db/repositories/sessions'

/**
 * Session 持久化（数据库无关）
 *
 * 底层通过 server/db 的 sessions 仓储访问数据库：
 * SQLite 模式使用独立的 data/sessions.db，Postgres 模式复用主库。
 *
 * 进程内缓存：远程库（Supabase / Hyperdrive）下每个请求查一次 sessions 表
 * 就是一次网络往返。这里用 Map 缓存会话快照：
 * - 命中（SESSION_CACHE_TTL 内）直接返回，不读库
 * - 滑动续期写库仍受 MIN_UPDATE_INTERVAL 节流
 * - 每 SESSION_CACHE_TTL 回源一次，因此多实例 / Workers 多 isolate 下
 *   登出、禁用等撤销操作最长延迟一个 TTL 生效
 */

export type SessionData = SessionRow

export interface AuthUser {
  userId: string
  username: string
  role: 'admin' | 'user'
  isLoggedIn: boolean
}

interface CachedSession {
  user: AuthUser
  /** 会话绝对过期时间（滑动续期时同步更新） */
  expiresAt: number
  /** 会话长度（秒） */
  maxAge: number
  /** 回源查库时间，超过 TTL 必须重新查库，保证撤销能最终生效 */
  cachedAt: number
  /** 上次写库续期时间 */
  lastTouchAt: number
}

/** 会话缓存有效期 */
const SESSION_CACHE_TTL = 30 * 1000

/** 「查无此会话」负缓存，避免失效 Cookie 反复打库 */
const SESSION_MISS_TTL = 5 * 1000

/** 最小更新间隔（毫秒），只有超过该时间才更新数据库 */
const MIN_UPDATE_INTERVAL = 5 * 60 * 1000

const MAX_CACHE_ENTRIES = 5000

const sessionCache = new Map<string, CachedSession>()
const sessionMissCache = new Map<string, number>()

/** 仅在 COOKIE_SECURE=true 时启用（内网应用一般没有 HTTPS） */
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true'

function toAuthUser(session: SessionRow): AuthUser {
  return {
    userId: session.user_id,
    username: session.username,
    role: session.role as AuthUser['role'],
    isLoggedIn: true
  }
}

function rememberMiss(sessionId: string, now: number): void {
  sessionMissCache.set(sessionId, now + SESSION_MISS_TTL)
}

function isMiss(sessionId: string, now: number): boolean {
  const expiresAt = sessionMissCache.get(sessionId)
  if (expiresAt === undefined) return false
  if (now < expiresAt) return true
  sessionMissCache.delete(sessionId)
  return false
}

function pruneSessionCache(now: number): void {
  for (const [sessionId, entry] of sessionCache.entries()) {
    if (entry.expiresAt <= now || now - entry.cachedAt > 60 * 60 * 1000) {
      sessionCache.delete(sessionId)
    }
  }
  for (const [sessionId, expiresAt] of sessionMissCache.entries()) {
    if (now >= expiresAt) sessionMissCache.delete(sessionId)
  }
  // 极端情况下（同一进程绑定大量会话）按插入顺序淘汰
  while (sessionCache.size > MAX_CACHE_ENTRIES) {
    const oldest = sessionCache.keys().next().value
    if (oldest === undefined) break
    sessionCache.delete(oldest)
  }
}

function storeSession(sessionId: string, entry: CachedSession, now: number): void {
  sessionCache.set(sessionId, entry)
  if (sessionCache.size > MAX_CACHE_ENTRIES) {
    pruneSessionCache(now)
  }
}

function setSessionCookie(event: H3Event, sessionId: string, maxAge: number): void {
  setCookie(event, 'sessionid', sessionId, {
    httpOnly: true,
    path: '/',
    maxAge,
    sameSite: 'lax',
    secure: COOKIE_SECURE
  })
}

/** 滑动续期：距上次写库超过 MIN_UPDATE_INTERVAL 或剩余时间不足 20% 时才更新 */
async function touchSessionIfNeeded(
  event: H3Event,
  sessionId: string,
  entry: CachedSession,
  now: number
): Promise<void> {
  const timeSinceLastUpdate = now - entry.lastTouchAt
  const remainingTime = entry.expiresAt - now
  const shouldUpdate =
    timeSinceLastUpdate >= MIN_UPDATE_INTERVAL ||
    remainingTime < entry.maxAge * 1000 * 0.2

  if (!shouldUpdate) return

  const newExpiresAt = now + entry.maxAge * 1000
  await sessionsRepo.touchSession(sessionId, newExpiresAt)

  entry.expiresAt = newExpiresAt
  entry.lastTouchAt = now
  setSessionCookie(event, sessionId, entry.maxAge)

  console.log(`[Session] Extended session ${sessionId}, new expires at: ${new Date(newExpiresAt).toISOString()}`)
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

  setSessionCookie(event, sessionId, maxAge)

  console.log(`[Session] Created session: ${sessionId} for user: ${user.username}`)
  return sessionId
}

/**
 * 读取会话 ID：优先 cookie，其次 `Authorization: Bearer <sessionId>`
 * 后者供浏览器扩展等无法携带 SameSite cookie 的调用方使用
 */
function getSessionId(event: H3Event): string | null {
  const cookieSession = getCookie(event, 'sessionid')
  if (cookieSession) return cookieSession

  const authorization = getRequestHeader(event, 'authorization')
  if (!authorization || !authorization.startsWith('Bearer ')) return null

  const token = authorization.slice('Bearer '.length).trim()
  return token || null
}

/**
 * 验证 Session 并返回登录身份
 */
export async function verifySession(event: H3Event): Promise<AuthUser | null> {
  const sessionId = getSessionId(event)
  if (!sessionId) {
    return null
  }

  const now = Date.now()
  const cached = sessionCache.get(sessionId)
  let lastTouchAt = 0

  if (cached) {
    // 缓存命中：不读库，只在需要时写库续期
    if (now <= cached.expiresAt && now - cached.cachedAt < SESSION_CACHE_TTL) {
      await touchSessionIfNeeded(event, sessionId, cached, now)
      return cached.user
    }
    // 缓存过期或需要回源：不直接删库（其他实例可能刚续期），交给下面的查库结果判断
    lastTouchAt = cached.lastTouchAt
    sessionCache.delete(sessionId)
  }

  // 负缓存命中：已知会话不存在，短期不再回源
  if (isMiss(sessionId, now)) {
    return null
  }

  const session = await sessionsRepo.getSessionById(sessionId)
  if (!session) {
    rememberMiss(sessionId, now)
    return null
  }

  if (now > session.expires_at) {
    await sessionsRepo.deleteSessionById(sessionId)
    rememberMiss(sessionId, now)
    console.log(`[Session] Expired session deleted: ${sessionId}`)
    return null
  }

  const entry: CachedSession = {
    user: toAuthUser(session),
    expiresAt: session.expires_at,
    maxAge: session.max_age,
    cachedAt: now,
    // 回源时保留上次续期时间，避免缓存过期后又立刻写库
    lastTouchAt
  }
  storeSession(sessionId, entry, now)
  await touchSessionIfNeeded(event, sessionId, entry, now)

  return entry.user
}

/**
 * 删除 Session（登出）
 */
export async function destroySession(event: H3Event): Promise<void> {
  const sessionId = getCookie(event, 'sessionid')
  if (sessionId) {
    sessionCache.delete(sessionId)
    sessionMissCache.delete(sessionId)
    await sessionsRepo.deleteSessionById(sessionId)
    deleteCookie(event, 'sessionid', { path: '/' })
    console.log(`[Session] Destroyed session: ${sessionId}`)
  }
}

/** 清除所有 Sessions */
export async function clearAllSessions(): Promise<void> {
  const count = await sessionsRepo.countAllSessions()
  await sessionsRepo.clearAllSessions()
  sessionCache.clear()
  sessionMissCache.clear()
  console.log(`[Session] All sessions cleared (${count} sessions removed)`)
}

/** 清理过期的 Sessions */
export async function cleanupExpiredSessions(): Promise<number> {
  const now = Date.now()
  const expiredCount = await sessionsRepo.countExpiredSessions(now)

  if (expiredCount > 0) {
    await sessionsRepo.deleteExpiredSessions(now)
    console.log(`[Session] Cleaned up ${expiredCount} expired sessions`)
  }

  pruneSessionCache(now)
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

  for (const [sessionId, entry] of sessionCache.entries()) {
    if (entry.user.userId === userId) {
      sessionCache.delete(sessionId)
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

  const cached = sessionCache.get(sessionId)
  if (cached) {
    cached.expiresAt = newExpiresAt
    cached.lastTouchAt = Date.now()
  }

  console.log(`[Session] Extended session ${sessionId} by ${additionalSeconds}s`)
  return true
}

/** 清理过期的缓存记录（防止内存泄漏），由定时任务与存活检查调用 */
export function cleanupSessionCache(): void {
  pruneSessionCache(Date.now())
}

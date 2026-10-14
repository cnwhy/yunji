import { and, count, desc, eq, gt, lt, sql } from 'drizzle-orm'
import { getSessionDb, type MainDb } from '../client'
import { sessions } from '../schema'

export type SessionRow = typeof sessions.$inferSelect

export interface CreateSessionData {
  id: string
  user_id: string
  username: string
  role: string
  is_disabled: number
  is_public: number
  is_default: number
  max_age: number
  expires_at: number
}

async function sdb(): Promise<MainDb> {
  return getSessionDb()
}

export async function insertSession(data: CreateSessionData) {
  const db = await sdb()
  await db.insert(sessions).values(data)
}

export async function getSessionById(sessionId: string): Promise<SessionRow | undefined> {
  const db = await sdb()
  const [row] = await db.select().from(sessions).where(eq(sessions.id, sessionId))
  return row
}

/** 刷新过期时间与最后访问时间（滑动续期） */
export async function touchSession(sessionId: string, expiresAt: number) {
  const db = await sdb()
  await db
    .update(sessions)
    .set({ expires_at: expiresAt, last_accessed_at: sql`CURRENT_TIMESTAMP` })
    .where(eq(sessions.id, sessionId))
}

export async function deleteSessionById(sessionId: string) {
  const db = await sdb()
  await db.delete(sessions).where(eq(sessions.id, sessionId))
}

export async function clearAllSessions() {
  const db = await sdb()
  await db.delete(sessions)
}

export async function countAllSessions(): Promise<number> {
  const db = await sdb()
  const [row] = await db.select({ count: count() }).from(sessions)
  return row?.count || 0
}

export async function countExpiredSessions(now: number): Promise<number> {
  const db = await sdb()
  const [row] = await db.select({ count: count() }).from(sessions).where(lt(sessions.expires_at, now))
  return row?.count || 0
}

export async function deleteExpiredSessions(now: number) {
  const db = await sdb()
  await db.delete(sessions).where(lt(sessions.expires_at, now))
}

export async function countActiveSessions(now: number): Promise<number> {
  const db = await sdb()
  const [row] = await db.select({ count: count() }).from(sessions).where(gt(sessions.expires_at, now))
  return row?.count || 0
}

export async function countUserSessions(userId: string): Promise<number> {
  const db = await sdb()
  const [row] = await db.select({ count: count() }).from(sessions).where(eq(sessions.user_id, userId))
  return row?.count || 0
}

export async function deleteUserSessions(userId: string) {
  const db = await sdb()
  await db.delete(sessions).where(eq(sessions.user_id, userId))
}

export async function listUserSessions(userId: string, now: number): Promise<SessionRow[]> {
  const db = await sdb()
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.user_id, userId), gt(sessions.expires_at, now)))
    .orderBy(desc(sessions.created_at))
}

/** 调试端点：全部 session（is_expired 在 JS 中计算，跨方言一致） */
export async function listSessionsForDebug() {
  const db = await sdb()
  const rows = await db.select().from(sessions).orderBy(desc(sessions.created_at))
  const now = Date.now()
  return rows.map((s) => ({
    ...s,
    is_expired: s.expires_at < now ? 1 : 0,
    expiresAt: new Date(s.expires_at).toISOString()
  }))
}

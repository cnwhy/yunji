import { getCookie, type H3Event } from 'h3'
import {
  findPublicUserById,
  findPublicUserByUsername,
  getDefaultPublicUser as fetchDefaultPublicUser
} from '#server/db/repositories/users'
import type { AuthUser } from './session-persistent'

/**
 * 公开用户（匿名访问 / 切换浏览）相关工具函数
 *
 * 与登录 Session 解耦：公开用户仅用于只读浏览，isLoggedIn 恒为 false。
 *
 * 中间件每个请求都要解析当前浏览身份，这些查询在远程库下同样是网络往返，
 * 因此按 ID / 用户名 / 默认用户做进程内缓存；用户被增删改时由调用方清理。
 */

const PUBLIC_USER_CACHE_TTL = 60 * 1000
const PUBLIC_USER_MISS_TTL = 5 * 1000
const MAX_PUBLIC_USER_CACHE = 500

interface CachedPublicUser {
  user: AuthUser | null
  cachedAt: number
}

const publicUserCache = new Map<string, CachedPublicUser>()

/**
 * 将 latin1 乱码还原为 UTF-8 原始字符串
 * 用于兼容旧版本未编码的中文用户 ID cookie
 * （旧版本直接把含中文的用户 ID 写入 cookie，浏览器按 UTF-8 字节发送、Node 按 latin1 解码后产生乱码）
 */
export function fixMojibake(str: string): string {
  try {
    return Buffer.from(str, 'latin1').toString('utf8')
  } catch {
    return str
  }
}

function toAuthUser(user: { id: string; username: string; role: string }): AuthUser {
  return {
    userId: user.id,
    username: user.username,
    role: user.role as AuthUser['role'],
    isLoggedIn: false
  }
}

function readPublicUserCache(key: string, now: number): CachedPublicUser | undefined {
  const entry = publicUserCache.get(key)
  if (!entry) return undefined
  const ttl = entry.user ? PUBLIC_USER_CACHE_TTL : PUBLIC_USER_MISS_TTL
  if (now - entry.cachedAt > ttl) {
    publicUserCache.delete(key)
    return undefined
  }
  return entry
}

function writePublicUserCache(key: string, user: AuthUser | null, now: number): void {
  publicUserCache.set(key, { user, cachedAt: now })
  if (publicUserCache.size > MAX_PUBLIC_USER_CACHE) {
    const oldest = publicUserCache.keys().next().value
    if (oldest !== undefined) publicUserCache.delete(oldest)
  }
}

/** 清空公开用户缓存：用户增删改、初始化、恢复备份后调用 */
export function clearPublicUserCache(): void {
  publicUserCache.clear()
}

/**
 * 根据用户 ID 查找有效的公开用户（is_public=1 且未禁用）
 */
export async function findValidPublicUserById(id: string): Promise<AuthUser | null> {
  if (!id) return null

  const key = `id:${id}`
  const now = Date.now()
  const cached = readPublicUserCache(key, now)
  if (cached !== undefined) return cached.user

  try {
    // 先按解码后的 ID 查询
    let user = await findPublicUserById(id)
    // 兼容旧版本未编码的中文 ID cookie：将 latin1 乱码还原为 UTF-8 后再次查询
    if (!user && /[^\x00-\x7F]/.test(id)) {
      user = await findPublicUserById(fixMojibake(id))
    }
    const authUser = user ? toAuthUser(user) : null
    writePublicUserCache(key, authUser, now)
    return authUser
  } catch (error) {
    console.error('[Auth] Failed to find public user by id:', error)
    return null
  }
}

/**
 * 根据用户名查找有效的公开用户（is_public=1 且未禁用）
 * 用户名在系统中唯一，可用于 /u/<username> 直达
 */
export async function findValidPublicUserByUsername(username: string): Promise<AuthUser | null> {
  if (!username) return null

  const key = `name:${username}`
  const now = Date.now()
  const cached = readPublicUserCache(key, now)
  if (cached !== undefined) return cached.user

  try {
    const user = await findPublicUserByUsername(username)
    const authUser = user ? toAuthUser(user) : null
    writePublicUserCache(key, authUser, now)
    return authUser
  } catch (error) {
    console.error('[Auth] Failed to find public user by username:', error)
    return null
  }
}

/**
 * 获取默认公开用户（用于匿名访问）
 * 优先返回 is_default=1 的用户，否则返回第一个 is_public=1 的用户
 */
export async function getDefaultPublicUser(): Promise<AuthUser | null> {
  const key = 'default'
  const now = Date.now()
  const cached = readPublicUserCache(key, now)
  if (cached !== undefined) return cached.user

  try {
    const user = await fetchDefaultPublicUser()
    const authUser = user ? toAuthUser(user) : null
    writePublicUserCache(key, authUser, now)
    return authUser
  } catch (error) {
    console.error('[Auth] Failed to get default public user:', error)
    return null
  }
}

/**
 * 获取用户手动选择的公开用户（从 cookie 中获取）
 */
export async function getSelectedPublicUser(event: H3Event): Promise<AuthUser | null> {
  const selectedPublicUserId = getCookie(event, 'public_user_id')
  if (!selectedPublicUserId) return null
  return findValidPublicUserById(selectedPublicUserId)
}

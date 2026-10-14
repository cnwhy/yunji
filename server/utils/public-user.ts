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
 */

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

/**
 * 根据用户 ID 查找有效的公开用户（is_public=1 且未禁用）
 */
export async function findValidPublicUserById(id: string): Promise<AuthUser | null> {
  if (!id) return null
  try {
    // 先按解码后的 ID 查询
    let user = await findPublicUserById(id)
    // 兼容旧版本未编码的中文 ID cookie：将 latin1 乱码还原为 UTF-8 后再次查询
    if (!user && /[^\x00-\x7F]/.test(id)) {
      user = await findPublicUserById(fixMojibake(id))
    }
    return user ? toAuthUser(user) : null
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
  try {
    const user = await findPublicUserByUsername(username)
    return user ? toAuthUser(user) : null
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
  try {
    const user = await fetchDefaultPublicUser()
    return user ? toAuthUser(user) : null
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

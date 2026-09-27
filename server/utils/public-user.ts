import { getCookie, type H3Event } from 'h3'
import { queryOne } from '../database'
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

function toAuthUser(user: any): AuthUser {
  return {
    userId: user.id,
    username: user.username,
    role: user.role,
    isLoggedIn: false
  }
}

/**
 * 根据用户 ID 查找有效的公开用户（is_public=1 且未禁用）
 */
export function findValidPublicUserById(id: string): AuthUser | null {
  if (!id) return null
  try {
    // 先按解码后的 ID 查询
    let user = queryOne<any>(
      'SELECT id, username, role FROM users WHERE id = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
      [id]
    )
    // 兼容旧版本未编码的中文 ID cookie：将 latin1 乱码还原为 UTF-8 后再次查询
    if (!user && /[^\x00-\x7F]/.test(id)) {
      const fixedUserId = fixMojibake(id)
      user = queryOne<any>(
        'SELECT id, username, role FROM users WHERE id = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
        [fixedUserId]
      )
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
export function findValidPublicUserByUsername(username: string): AuthUser | null {
  if (!username) return null
  try {
    const user = queryOne<any>(
      'SELECT id, username, role FROM users WHERE username = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
      [username]
    )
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
export function getDefaultPublicUser(): AuthUser | null {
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

    return user ? toAuthUser(user) : null
  } catch (error) {
    console.error('[Auth] Failed to get default public user:', error)
    return null
  }
}

/**
 * 获取用户手动选择的公开用户（从 cookie 中获取）
 */
export function getSelectedPublicUser(event: H3Event): AuthUser | null {
  const selectedPublicUserId = getCookie(event, 'public_user_id')
  if (!selectedPublicUserId) return null
  return findValidPublicUserById(selectedPublicUserId)
}

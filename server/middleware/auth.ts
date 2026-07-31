import { defineEventHandler, getCookie, createError } from 'h3'
import { queryOne } from '../database'
import { verifySession, type AuthUser } from '#server/utils'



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
 * 将 latin1 乱码还原为 UTF-8 原始字符串
 * 用于兼容旧版本未编码的中文用户 ID cookie
 * （旧版本直接把含中文的用户 ID 写入 cookie，浏览器按 UTF-8 字节发送、Node 按 latin1 解码后产生乱码）
 */
function fixMojibake(str: string): string {
  try {
    return Buffer.from(str, 'latin1').toString('utf8')
  } catch {
    return str
  }
}

/**
 * 获取用户手动选择的公开用户（从 cookie 中获取）
 */
function getSelectedPublicUser(event: any): AuthUser | null {
  const selectedPublicUserId = getCookie(event, 'public_user_id')
  if (selectedPublicUserId) {
    try {
      // 先按解码后的 ID 查询
      let user = queryOne<any>(
        'SELECT id, username, role FROM users WHERE id = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
        [selectedPublicUserId]
      )
      // 兼容旧版本未编码的中文 ID cookie：将 latin1 乱码还原为 UTF-8 后再次查询
      if (!user && /[^\x00-\x7F]/.test(selectedPublicUserId)) {
        const fixedUserId = fixMojibake(selectedPublicUserId)
        user = queryOne<any>(
          'SELECT id, username, role FROM users WHERE id = ? AND is_public = 1 AND is_disabled = 0 LIMIT 1',
          [fixedUserId]
        )
      }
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
    '/api/setup',
    '/api/settings',
  ]

  const privatePaths = [
    '/api/backup',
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
    const urlParent = new URL(url, 'http://localhost');

    console.log('[Auth] Checking auth for', urlParent.pathname, 'method', method)
    
    // 如果是私有路径或写操作，必须登录且需要相应权限
    if (privatePaths.includes(urlParent.pathname) || ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      if (!user || !user.isLoggedIn) {
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: '未登录' })
      }
      return
    }
    
    // GET 请求如果没有用户（没有公开用户），返回 401
    if (!user) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: '未登录' })
    }
  }
})

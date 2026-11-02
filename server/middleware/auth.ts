import { defineEventHandler, createError, getRequestHeader, setCookie, deleteCookie } from 'h3'
import {
  verifySession,
  getDefaultPublicUser,
  getSelectedPublicUser,
  findValidPublicUserByUsername,
  type AuthUser
} from '#server/utils'
import { tServer } from '#server/utils/i18n'

/** 静态资源前缀：Node / Docker 部署下这些请求同样会经过 server 中间件 */
const STATIC_ASSET_PREFIXES = ['/_nuxt/', '/uploads/', '/_ipx/', '/__nuxt']
const STATIC_FILE_RE = /\.[a-z0-9]{2,5}$/i

/**
 * 完全不需要身份上下文的接口：
 * 提前放行可避免每个图标、每次初始化探活都回源查询 session / 用户表
 */
const IDENTITY_FREE_API_PREFIXES = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/token',
  '/api/users/public',
  '/api/iconify-proxy',
  '/api/icon-analyzer',
  '/api/icon-to-dataurl',
  '/api/setup'
]

function isIdentityFreePath(pathname: string): boolean {
  if (STATIC_ASSET_PREFIXES.some(prefix => pathname.startsWith(prefix))) return true
  if (STATIC_FILE_RE.test(pathname)) return true
  return IDENTITY_FREE_API_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

/**
 * 解析本次请求显式指定的公开空间：
 * 1. SSR 内部请求透传的 `x-view-username` header（来自 /u/<username> 页面）
 * 2. 页面路径 /u/<username>
 * 仅接受「公开且未禁用」的用户，因此不会造成越权。
 */
async function resolveRequestedPublicUser(event: any): Promise<AuthUser | null> {
  const headerUsername = getRequestHeader(event, 'x-view-username')
  if (headerUsername) {
    const user = await findValidPublicUserByUsername(headerUsername)
    if (user) return user
  }

  const pathname = (event.path || '').split('?')[0]
  if (pathname.startsWith('/u/')) {
    const segment = pathname.slice(3)
    if (segment) {
      let username = segment
      try {
        username = decodeURIComponent(segment)
      } catch {
        username = segment
      }
      const user = await findValidPublicUserByUsername(username)
      if (user) return user
    }
  }

  return null
}

/**
 * 改写本次请求的 Cookie 头（仅影响当前服务端请求，供 SSR 内部 API 调用透传）
 */
function writeRequestCookie(event: any, name: string, value: string | null) {
  const raw = getRequestHeader(event, 'cookie') || ''
  const parts = raw.split(';').map(s => s.trim()).filter(Boolean).filter(c => !c.startsWith(`${name}=`))
  if (value !== null) parts.push(`${name}=${encodeURIComponent(value)}`)
  // Workers 运行时的事件对象没有 Node 请求对象，此处的改写会安全跳过
  const headers = event.node?.req?.headers
  if (!headers) return
  if (parts.length) {
    headers.cookie = parts.join('; ')
  } else {
    delete headers.cookie
  }
}

/**
 * 全局认证中间件
 *
 * 采用「两层身份」模型：
 * - sessionUser：真实登录身份（由 sessionid cookie 或 Authorization: Bearer 决定），只有它决定能否写/管理/登出
 * - user：当前浏览身份（effective），可被 /u/<username> 或 public_user_id cookie 覆盖为某个公开账号，
 *         所有数据接口使用它进行数据隔离；被覆盖时 isLoggedIn=false，天然只读。
 *
 * 对所有 /api 路径（除了公开接口）进行认证检查：
 * - GET 请求：允许匿名访问（使用公开用户）
 * - POST/PUT/DELETE/PATCH 请求：必须真实登录且未处于公开浏览模式
 */
export default defineEventHandler(async (event) => {
  const url = event.path
  const method = event.method?.toUpperCase() || 'GET'

  // 定义公开接口（不需要认证）
  const publicPaths = [
    '/api/auth/login',
    '/api/auth/me',
    '/api/auth/logout',
    '/api/auth/token',
    '/api/users/public',
    '/api/iconify-proxy',
    '/api/icon-analyzer',
    '/api/setup',
    '/api/settings',
  ]

  const privatePaths = [
    '/api/backup',
  ]

  // 根路径 / 始终表示「自己的账号 / 默认公开空间」：忽略并清除公开空间选择，
  // 避免切换后再次访问根路径仍显示上次选择的公开空间。
  const pathname = (url || '').split('?')[0]
  if (pathname === '/') {
    writeRequestCookie(event, 'public_user_id', null)
    deleteCookie(event, 'public_user_id', { path: '/' })
  }

  // 静态资源与无需身份的接口：直接放行，不查询会话表
  if (isIdentityFreePath(pathname)) {
    return
  }

  // 1. 真实登录身份
  const sessionUser = await verifySession(event)

  // 2. 解析显式指定的公开空间（URL / SSR header），并持久化到 cookie
  const requestedPublicUser = await resolveRequestedPublicUser(event)
  if (requestedPublicUser) {
    setCookie(event, 'public_user_id', requestedPublicUser.userId, {
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: false
    })
  }

  // 3. 计算当前浏览身份
  const selectedPublicUser = requestedPublicUser || (await getSelectedPublicUser(event))
  let user: AuthUser | null = null
  let isViewingAsPublic = false

  if (sessionUser) {
    // 浏览的公开空间如果是自己，视同浏览自己的空间（避免 /u/<自己的用户名> 被误判为公开浏览）
    if (selectedPublicUser && selectedPublicUser.userId !== sessionUser.userId) {
      user = selectedPublicUser
      isViewingAsPublic = true
    } else {
      user = sessionUser
    }
  } else {
    user = selectedPublicUser || (await getDefaultPublicUser())
  }

  event.context.sessionUser = sessionUser
  event.context.user = user
  event.context.isViewingAsPublic = isViewingAsPublic

  // 如果是公开接口，跳过认证
  if (publicPaths.some(path => url.startsWith(path))) {
    return
  }

  // 对所有其他 API 请求进行认证检查
  if (url.startsWith('/api/')) {
    const urlParent = new URL(url, 'http://localhost')

    console.log('[Auth] Checking auth for', urlParent.pathname, 'method', method)

    // 如果是私有路径或写操作，必须真实登录且未处于公开浏览模式
    if (privatePaths.includes(urlParent.pathname) || ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      if (!sessionUser || isViewingAsPublic) {
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: tServer(event, 'server.auth.notLoggedIn') })
      }
      return
    }

    // GET 请求如果没有用户（没有公开用户），返回 401
    if (!user) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: tServer(event, 'server.auth.notLoggedIn') })
    }
  }
})

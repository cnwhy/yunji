import { createError } from 'h3'
import type { AuthUser } from '#server/utils'
import { tServer } from '#server/utils/i18n'

/**
 * 从事件上下文中获取已认证的用户信息
 * 注意：此函数假设 auth 中间件已经执行并验证了用户身份
 */
export function requireAuth(event: any): AuthUser {
  const user = event.context.user

  if (!user) {
    // 理论上不应该到达这里，因为中间件已经拦截了未授权请求
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: tServer(event, 'server.auth.notLoggedIn') })
  }

  return user
}

/**
 * 获取真实登录身份：必须是已登录会话，且未处于「浏览他人公开空间」状态
 * 用于写操作需要落到「当前登录者自己的空间」的场景
 */
export function requireSessionUser(event: any): AuthUser {
  const sessionUser = event.context.sessionUser as AuthUser | undefined
  const isViewingAsPublic = !!event.context.isViewingAsPublic

  if (!sessionUser || isViewingAsPublic) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: tServer(event, 'server.auth.notLoggedInOrPublic') })
  }

  return sessionUser
}

/**
 * 检查用户是否为管理员
 */
export function requireAdmin(event: any): AuthUser {
  const user = requireAuth(event)
  // 必须为已登录状态：匿名公开用户（isLoggedIn=false）即使 role 为 admin 也不授予管理权限
  if (!user.isLoggedIn || user.role !== 'admin') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: tServer(event, 'server.auth.adminRequired') })
  }
  return user
}

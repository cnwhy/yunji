import { createError } from 'h3'
import type { AuthUser } from '#server/utils'

/**
 * 从事件上下文中获取已认证的用户信息
 * 注意：此函数假设 auth 中间件已经执行并验证了用户身份
 */
export function requireAuth(event: any): AuthUser {
  const user = event.context.user

  if (!user) {
    // 理论上不应该到达这里，因为中间件已经拦截了未授权请求
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: '未登录' })
  }

  return user
}

/**
 * 检查用户是否为管理员
 */
export function requireAdmin(event: any): AuthUser {
  const user = requireAuth(event)
  // 必须为已登录状态：匿名公开用户（isLoggedIn=false）即使 role 为 admin 也不授予管理权限
  if (!user.isLoggedIn || user.role !== 'admin') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: '需要管理员权限' })
  }
  return user
}

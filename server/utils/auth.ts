import type { AuthUser } from '../middleware/auth'

/**
 * 从事件上下文中获取已认证的用户信息
 * 注意：此函数假设 auth 中间件已经执行并验证了用户身份
 */
export function requireAuth(event: any): AuthUser {
  const user = event.context.user
  
  if (!user) {
    // 理论上不应该到达这里，因为中间件已经拦截了未授权请求
    throw new Error('用户未认证')
  }
  
  return user
}

/**
 * 检查用户是否为管理员
 */
export function requireAdmin(event: any): AuthUser {
  const user = requireAuth(event)
  
  if (user.role !== 'admin') {
    throw new Error('需要管理员权限')
  }
  
  return user
}

import { defineEventHandler } from 'h3'

export default defineEventHandler((event) => {
  const user = event.context.user
  const sessionUser = event.context.sessionUser
  const isViewingAsPublic = !!event.context.isViewingAsPublic

  return {
    // 当前浏览身份（用于渲染数据）
    user: user
      ? {
          id: user.userId,
          username: user.username,
          role: user.role,
          isLoggedIn: user.isLoggedIn
        }
      : null,
    // 真实登录身份（用于「我的账号 / 返回我的账号 / 登出」）
    sessionUser: sessionUser
      ? {
          id: sessionUser.userId,
          username: sessionUser.username,
          role: sessionUser.role
        }
      : null,
    // 已登录但正在浏览公开空间
    isViewingAsPublic
  }
})

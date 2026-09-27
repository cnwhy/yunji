/**
 * 主题中间件 - 在 SSR 时从 cookie / 客户端提示读取主题设置（全局）
 */

export default defineNuxtRouteMiddleware((to, from) => {
  initTheme()
})

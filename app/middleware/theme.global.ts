/**
 * 主题中间件 - 在 SSR 时从 cookie 读取主题设置（全局）
 */
import { parseCookies } from 'h3'

export default defineNuxtRouteMiddleware((to, from) => {
  
  initTheme()
})

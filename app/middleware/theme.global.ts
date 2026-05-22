/**
 * 主题中间件 - 在 SSR 时从 cookie 读取主题设置（全局）
 */
import { parseCookies } from 'h3'

export default defineNuxtRouteMiddleware((to, from) => {
  // 只在服务端执行
  if (import.meta.server) {
    console.log('[server] middleware theme');
    const event = useRequestEvent()
    if (event) {
      // 从请求头中获取 cookie
      const cookies = parseCookies(event)
      const theme = cookies.theme as 'light' | 'dark' | undefined
      
      if (theme && (theme === 'light' || theme === 'dark')) {
        // 将主题设置到 Nuxt 的 payload 中，供客户端使用
        const nuxtApp = useNuxtApp()
        nuxtApp.payload.theme = theme
        
        // 关键：在 middleware 中使用 useHead 设置 html 标签属性
        // 这样确保在 SSR 渲染时 HTML 就包含 data-theme 属性
        useHead({
          htmlAttrs: {
            'data-theme': theme
          }
        })
      }
    }
  }
})

import { defineEventHandler, getCookie, deleteCookie } from 'h3'

// 引用登录接口中的 sessions Map
// 在实际生产中，应该将 sessions 提取到一个共享的工具文件�?
import loginHandler from './login.post'

// 由于 ES Module 缓存，我们需要一种方式来访问同一�?Map
// 这里我们使用 globalThis 来模拟单例（仅用于演示，生产环境建议用独立文件）
const sessions = (globalThis as any).__sessions || new Map()
if (!(globalThis as any).__sessions) {
  (globalThis as any).__sessions = sessions
}

export default defineEventHandler((event) => {
  const sessionId = getCookie(event, 'sessionid')
  
  if (sessionId) {
    sessions.delete(sessionId)
    deleteCookie(event, 'sessionid', { path: '/' })
  }

  return { success: true }
})

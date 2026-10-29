import { defineNitroPlugin } from 'nitropack/runtime'
import { disposeRequestDb } from '../db/client'

/**
 * 请求级数据库连接回收（Cloudflare Workers）
 *
 * Workers 下 postgres.js 的 socket 不允许跨请求复用，因此连接在请求内创建、
 * 在响应结束后释放。DNS/连接关闭交给 ctx.waitUntil，不阻塞响应。
 * Node / Docker 下请求级状态不存在，本钩子为空操作。
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('afterResponse', (event) => {
    disposeRequestDb(event)
  })
})

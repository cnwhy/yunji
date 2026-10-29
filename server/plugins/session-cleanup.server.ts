/**
 * Session 清理插件
 *
 * 在服务器启动时自动启动 Session 清理任务
 * 定期清理过期的 Sessions,保持数据库整洁
 *
 * Cloudflare Workers 不支持常驻定时器（setInterval），此插件会跳过启动，
 * 请改用 wrangler.jsonc 中的 Cron Trigger + /api/session-cleanup（或手动触发）。
 */

import { defineNitroPlugin } from 'nitropack/runtime'
import { startSessionCleanup, stopSessionCleanup } from '../utils/session-cleanup'
import { isCloudflareWorkerRuntime } from '../utils/runtime-env'

export default defineNitroPlugin((nitroApp) => {
  if (isCloudflareWorkerRuntime()) {
    console.log('[Plugin] Session cleanup skipped on Cloudflare Workers (use Cron Trigger instead)')
    return
  }

  console.log('[Plugin] Session cleanup task started (interval: 60 minutes)')
  // 启动清理任务,每 60 分钟清理一次
  startSessionCleanup(60)


  // 在应用关闭时停止清理任务
  nitroApp.hooks.hook('close', () => {
    stopSessionCleanup()
    console.log('[Plugin] Session cleanup task stopped')
  })
})

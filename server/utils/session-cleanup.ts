/**
 * Session 清理定时任务
 * 
 * 这个模块提供定期清理过期 Sessions 的功能
 * 可以在服务器启动时初始化
 */

import { cleanupExpiredSessions, getActiveSessionCount } from '../utils/session-persistent'

let cleanupInterval: NodeJS.Timeout | null = null

/**
 * 启动 Session 清理定时任务
 * @param intervalMinutes 清理间隔（分钟），默认 60 分钟
 */
export function startSessionCleanup(intervalMinutes: number = 60): void {
  // 如果已有定时任务，先清除
  if (cleanupInterval) {
    clearInterval(cleanupInterval)
  }

  const intervalMs = intervalMinutes * 60 * 1000
  
  console.log(`[Session Cleanup] Starting cleanup task, interval: ${intervalMinutes} minutes`)
  
  // 立即执行一次清理
  performCleanup()
  
  // 设置定时任务
  cleanupInterval = setInterval(performCleanup, intervalMs)
}

/**
 * 执行清理操作
 */
function performCleanup(): void {
  try {
    const cleanedCount = cleanupExpiredSessions()
    const activeCount = getActiveSessionCount()
    
    console.log(`[Session Cleanup] Cleaned: ${cleanedCount}, Active sessions: ${activeCount}`)
  } catch (error) {
    console.error('[Session Cleanup] Error during cleanup:', error)
  }
}

/**
 * 停止 Session 清理定时任务
 */
export function stopSessionCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval)
    cleanupInterval = null
    console.log('[Session Cleanup] Cleanup task stopped')
  }
}

/**
 * 手动触发一次清理
 */
export function manualCleanup(): { cleaned: number; active: number } {
  const cleaned = cleanupExpiredSessions()
  const active = getActiveSessionCount()
  
  console.log(`[Session Cleanup] Manual cleanup - Cleaned: ${cleaned}, Active: ${active}`)
  
  return { cleaned, active }
}

// 导出当前状态
export function getCleanupStatus(): { isRunning: boolean; activeSessions: number } {
  return {
    isRunning: cleanupInterval !== null,
    activeSessions: getActiveSessionCount()
  }
}
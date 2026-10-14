/**
 * 调试端点：查看所有 Sessions
 *
 * 仅用于开发环境，生产环境请删除或添加权限控制
 */
import { defineEventHandler } from 'h3'
import { listSessionsForDebug } from '#server/db/repositories/sessions'
import { requireAdmin } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  // 仅允许管理员访问
  requireAdmin(event)

  const sessions = await listSessionsForDebug()

  return {
    total: sessions.length,
    active: sessions.filter((s) => !s.is_expired).length,
    expired: sessions.filter((s) => s.is_expired).length,
    sessions: sessions.map((s) => ({
      ...s,
      createdAt: s.created_at,
      lastAccessedAt: s.last_accessed_at
    }))
  }
})

/**
 * 调试端点：查看所有 Sessions
 * 
 * 仅用于开发环境，生产环境请删除或添加权限控制
 */
import { defineEventHandler } from 'h3'
import { sessionQueryAll } from '../../session-database'
import { requireAdmin } from '../../utils/auth'

export default defineEventHandler((event) => {
  // 仅允许管理员访问
  requireAdmin(event)
  
  const sessions = sessionQueryAll(`
    SELECT 
      id, 
      user_id, 
      username, 
      role, 
      expires_at,
      created_at,
      last_accessed_at,
      CASE 
        WHEN expires_at < strftime('%s', 'now') * 1000 THEN 1 
        ELSE 0 
      END as is_expired
    FROM sessions 
    ORDER BY created_at DESC
  `)
  
  return {
    total: sessions.length,
    active: sessions.filter((s: any) => !s.is_expired).length,
    expired: sessions.filter((s: any) => s.is_expired).length,
    sessions: sessions.map((s: any) => ({
      ...s,
      expiresAt: new Date(s.expires_at).toISOString(),
      createdAt: s.created_at,
      lastAccessedAt: s.last_accessed_at
    }))
  }
})
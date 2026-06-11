import { defineEventHandler, readBody, createError } from 'h3'
import { execute, transaction, queryAll } from '../../database'
import { requireAdmin } from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    const body = await readBody<Record<string, string>>(event)
    if (!body || Object.keys(body).length === 0) {
      throw createError({ statusCode: 400, message: '设置数据不能为空' })
    }

    // 在事务中批量更新设置
    transaction(() => {
      for (const [key, value] of Object.entries(body)) {
        execute(
          `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
          [key, value]
        )
      }
    })()

    // 返回更新后的所有设置
    const rows = queryAll<{ key: string; value: string }>('SELECT key, value FROM system_settings')
    const settings: Record<string, string> = {}
    for (const row of rows) {
      settings[row.key] = row.value
    }
    return settings
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `保存设置失败: ${error.message}`
    })
  }
})

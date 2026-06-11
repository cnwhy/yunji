import { defineEventHandler } from 'h3'
import { queryAll } from '../../database'

export default defineEventHandler(() => {
  try {
    const rows = queryAll<{ key: string; value: string }>('SELECT key, value FROM system_settings')
    const settings: Record<string, string> = {}
    for (const row of rows) {
      settings[row.key] = row.value
    }
    return settings
  } catch (error: any) {
    console.error('[Settings] 获取设置失败:', error)
    return {}
  }
})

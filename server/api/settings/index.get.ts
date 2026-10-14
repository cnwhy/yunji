import { defineEventHandler } from 'h3'
import { getAllSettings } from '#server/db/repositories/settings'

export default defineEventHandler(async () => {
  try {
    return await getAllSettings()
  } catch (error: any) {
    console.error('[Settings] 获取设置失败:', error)
    return {}
  }
})

import { defineEventHandler } from 'h3'
import { getEffectiveSettings } from '#server/db/repositories/settings'

export default defineEventHandler(async (event) => {
  try {
    // event.context.user 即「当前浏览空间」：本人 / 公开空间 / 匿名默认公开用户
    return await getEffectiveSettings(event.context.user?.userId)
  } catch (error: any) {
    console.error('[Settings] 获取设置失败:', error)
    return {}
  }
})

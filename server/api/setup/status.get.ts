import { defineEventHandler } from 'h3'
import { isDbFileExists, isDbInitialized } from '#server/db/client'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    // SQLite 模式：先检查文件是否存在（不触发连接创建）；Postgres 恒为 true
    if (!isDbFileExists()) {
      return { needsSetup: true, isNewDatabase: true }
    }

    // 文件存在，检查是否有用户数据
    const initialized = await isDbInitialized()
    return {
      needsSetup: !initialized,
      isNewDatabase: false
    }
  } catch (error) {
    console.error('[Setup] 检查初始化状态失败:', error)
    return {
      needsSetup: true,
      isNewDatabase: true,
      error: tServer(event, 'server.setup.statusCheckFailed')
    }
  }
})

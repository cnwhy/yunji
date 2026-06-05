import { defineEventHandler } from 'h3'
import { isDbFileExists, isDbInitialized } from '#server/database'

export default defineEventHandler(() => {
  try {
    // 先检查文件是否存在（不触发 SQLite）
    if (!isDbFileExists()) {
      return { needsSetup: true, isNewDatabase: true }
    }
    
    // 文件存在，检查是否有用户数据
    const initialized = isDbInitialized()
    return {
      needsSetup: !initialized,
      isNewDatabase: false
    }
  } catch (error) {
    console.error('[Setup] 检查初始化状态失败:', error)
    return {
      needsSetup: true,
      isNewDatabase: true,
      error: '无法检查数据库状态'
    }
  }
})

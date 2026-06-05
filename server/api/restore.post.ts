import { defineEventHandler, createError, readRawBody } from 'h3'
import fs from 'fs'
import path from 'path'
import { requireAdmin, clearAllSessions, saveDataToTemp, replaceDatabaseFile, cleanupTempFiles, validateDatabaseFile } from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    // 获取上传的文件数据
    // 获取上传的文件数据
    const tempPath = await saveDataToTemp(event)
    // 验证数据库文件
    const validation = validateDatabaseFile(tempPath)
    if (!validation.valid) {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
      throw createError({ statusCode: 500, message: validation.error || '上传的数据库文件无效' })
    }

    // 替换数据库文件
    const { backupPath } = replaceDatabaseFile(tempPath)

    // 清除所有session，强制用户重新登录
    clearAllSessions()

    return {
      success: true,
      message: '恢复成功，请刷新页面',
      backupPath
    }
  } catch (error: any) {
    cleanupTempFiles()
    throw createError({
      statusCode: 500,
      message: `恢复失败: ${error.message}`
    })
  }
})

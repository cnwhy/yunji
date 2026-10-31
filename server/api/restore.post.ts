import { defineEventHandler, createError } from 'h3'
import fs from 'fs'
import { importBackupData } from '#server/db/repositories/backup'
import {
  requireAdmin,
  clearAllSessions,
  clearPublicUserCache,
  saveDataToTemp,
  replaceDatabaseFile,
  cleanupTempFiles,
  parseBackupFile
} from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    // 获取上传的文件数据并解析（自动识别 SQLite / JSON）
    const tempPath = await saveDataToTemp(event)
    const parsed = parseBackupFile(tempPath)
    if (!parsed.valid) {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
      throw createError({ statusCode: 400, message: parsed.error || '上传的备份文件无效' })
    }

    const { backup } = parsed

    if (backup.format === 'sqlite') {
      // SQLite 模式：数据库文件整体替换（Postgres 模式已在解析阶段被拒绝）
      replaceDatabaseFile(backup.tempPath!)
    } else {
      // JSON 备份：事务内清空并重建数据（支持两种模式，可用于 SQLite → Postgres 迁移）
      await importBackupData(backup.json!)
    }

    // 清除所有session，强制用户重新登录
    await clearAllSessions()
    clearPublicUserCache()

    return {
      success: true,
      message: '恢复成功，请刷新页面'
    }
  } catch (error: any) {
    cleanupTempFiles()
    throw createError({
      statusCode: error.statusCode || 500,
      message: `恢复失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, sendStream, getQuery } from 'h3'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { requireAdmin } from '#server/utils'
import { dialect, vacuumIntoBackup } from '#server/db/client'
import { exportAllData } from '#server/db/repositories/backup'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  try {
    const timestamp = new Date().toISOString().replace(/[:.\-]/g, '')
    const wantJson = getQuery(event).format === 'json' || dialect === 'postgres'

    if (wantJson) {
      // JSON 备份（Postgres 模式默认；任意模式可通过 ?format=json 指定，用于跨数据库迁移）
      const data = await exportAllData()
      event.node.res.setHeader('Content-Type', 'application/json; charset=utf-8')
      event.node.res.setHeader('Content-Disposition', `attachment; filename="backup-${timestamp}.json"`)
      return JSON.stringify(data, null, 2)
    }

    // SQLite 文件备份（VACUUM INTO 快照）
    const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yunji-backup-'))
    const backupFilePath = path.join(backupDir, `backup-${timestamp}.db`)
    vacuumIntoBackup(backupFilePath)
    console.log(`[Backup] Created backup file: ${backupFilePath}`)

    event.node.res.setHeader('Content-Type', 'application/octet-stream')
    event.node.res.setHeader('Content-Disposition', `attachment; filename="backup-${timestamp}.db"`)
    event.node.res.setHeader('Content-Length', fs.statSync(backupFilePath).size.toString())

    const fileStream = fs.createReadStream(backupFilePath)
    fileStream.on('close', () => {
      try { fs.rmSync(backupDir, { recursive: true, force: true }) } catch {}
    })

    return sendStream(event, fileStream)
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `备份失败: ${error.message}`
    })
  }
})

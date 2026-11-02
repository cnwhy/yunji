import { defineEventHandler, createError, sendStream, getQuery, setResponseHeader } from 'h3'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { requireAdmin } from '#server/utils'
import { getDialect, vacuumIntoBackup } from '#server/db/client'
import { exportAllData } from '#server/db/repositories/backup'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  try {
    const timestamp = new Date().toISOString().replace(/[:.\-]/g, '')
    // Postgres / Hyperdrive 模式下没有本地 .db 文件，只能走 JSON 备份
    const wantJson = getQuery(event).format === 'json' || getDialect() === 'postgres'

    if (wantJson) {
      // JSON 备份（Postgres 模式默认；任意模式可通过 ?format=json 指定，用于跨数据库迁移）
      const data = await exportAllData()
      setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
      setResponseHeader(event, 'Content-Disposition', `attachment; filename="backup-${timestamp}.json"`)
      return JSON.stringify(data, null, 2)
    }

    // SQLite 文件备份（VACUUM INTO 快照，仅 Node / Docker 环境可达）
    const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yunji-backup-'))
    const backupFilePath = path.join(backupDir, `backup-${timestamp}.db`)
    vacuumIntoBackup(backupFilePath)
    console.log(`[Backup] Created backup file: ${backupFilePath}`)

    setResponseHeader(event, 'Content-Type', 'application/octet-stream')
    setResponseHeader(event, 'Content-Disposition', `attachment; filename="backup-${timestamp}.db"`)
    setResponseHeader(event, 'Content-Length', fs.statSync(backupFilePath).size)

    const fileStream = fs.createReadStream(backupFilePath)
    fileStream.on('close', () => {
      try { fs.rmSync(backupDir, { recursive: true, force: true }) } catch {}
    })

    return sendStream(event, fileStream)
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.backup.backupFailed', { error: error.message })
    })
  }
})

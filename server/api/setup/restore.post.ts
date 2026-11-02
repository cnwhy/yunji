import { defineEventHandler, createError } from 'h3'
import fs from 'fs'
import { isDbInitialized } from '#server/db/client'
import { importBackupData } from '#server/db/repositories/backup'
import { getFirstAdmin } from '#server/db/repositories/users'
import {
    replaceDatabaseFile, cleanupTempFiles, saveDataToTemp, parseBackupFile
} from '#server/utils'
import { clearPublicUserCache } from '#server/utils/public-user'
import { tServer, localizeBackupError } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
    try {
        // 检查系统是否已初始化，防止未授权覆盖数据库
        if (await isDbInitialized()) {
            throw createError({
                statusCode: 403,
                message: tServer(event, 'server.setup.alreadyInitializedImport')
            })
        }

        // 获取上传的文件数据并解析（自动识别 SQLite / JSON）
        const tempPath = await saveDataToTemp(event)
        const parsed = parseBackupFile(tempPath)
        if (!parsed.valid) {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
            throw createError({ statusCode: 400, message: localizeBackupError(event, parsed.error) || tServer(event, 'server.setup.invalidBackup') })
        }
        const { backup } = parsed

        let backupPath: string | null = null
        if (backup.format === 'sqlite') {
            // SQLite 数据库文件整体替换（清理 WAL 文件，完整等待关闭；Postgres 模式已在解析阶段被拒绝）
            backupPath = replaceDatabaseFile(backup.tempPath!, {
                cleanupWal: true,
                waitMs: 500
            }).backupPath
        } else {
            // JSON 备份：事务内清空并重建数据（连接惰性初始化会自动建表）
            await importBackupData(backup.json!)
            backupPath = null
        }

        clearPublicUserCache()

        // 获取管理员信息供前端展示
        const adminUser = await getFirstAdmin()

        return {
            success: true,
            message: tServer(event, 'server.setup.importSuccess', { count: backup.userCount }),
            userCount: backup.userCount,
            adminUser: adminUser
                ? { id: adminUser.id, username: adminUser.username, role: adminUser.role }
                : null,
            hasBackup: backupPath ? fs.existsSync(backupPath) : false
        }
    } catch (error: any) {
        cleanupTempFiles()
        return { error: error.message || tServer(event, 'server.setup.restoreFailed') }
    }
})

import { defineEventHandler, readRawBody, createError } from 'h3'
import fs from 'fs'
import path from 'path'
import { initializeDb, isDbFileExists, isDbInitialized, queryOne } from '#server/database'
import {
    validateDatabaseFile, replaceDatabaseFile, cleanupTempFiles, saveDataToTemp
} from '#server/utils'

export default defineEventHandler(async (event) => {
    try {
        // 检查系统是否已初始化，防止未授权覆盖数据库
        if (isDbInitialized()) {
            throw createError({
                statusCode: 403,
                message: '系统已初始化，不能通过引导页导入，请使用管理员登录后在系统管理中导入'
            })
        }

        // 获取上传的文件数据
        const tempPath = await saveDataToTemp(event)
        
        // 验证数据库文件
        const validation = validateDatabaseFile(tempPath, true)
        if (!validation.valid) {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
            throw createError({ statusCode: 500, message: validation.error || '上传的数据库文件无效' })
        }
        // 确保数据目录已创建
        if (!isDbFileExists()) {
            initializeDb()
        }

        // 替换数据库文件（清理 WAL 文件，完整等待关闭）
        const { backupPath } = replaceDatabaseFile(tempPath, {
            cleanupWal: true,
            waitMs: 500
        })

        // 获取管理员信息供前端展示
        const adminUser = queryOne<any>(
            'SELECT id, username, role FROM users WHERE role = ? ORDER BY created_at ASC LIMIT 1',
            ['admin']
        )

        return {
            success: true,
            message: `数据导入成功！共 ${validation.userCount} 个用户`,
            userCount: validation.userCount,
            adminUser: adminUser
                ? { id: adminUser.id, username: adminUser.username, role: adminUser.role }
                : null,
            hasBackup: fs.existsSync(backupPath)
        }
    } catch (error: any) {
        cleanupTempFiles()
        return { error: error.message || '恢复失败' }
    }
})

import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import { closeDatabase, reinitializeDatabase } from '#server/database'
import { H3Event, readRawBody, createError, type EventHandlerRequest } from 'h3'

export interface ValidateResult {
    valid: boolean
    error?: string
    userCount?: number
}

export interface ReplaceResult {
    backupPath: string
}

// 验证上传的数据库文件
export function validateDatabaseFile(
    tempPath: string,
    checkUserData = false
): ValidateResult {
    let tempDb: Database.Database | null = null
    try {
        tempDb = new Database(tempPath)
        // 执行完整性检查
        const result = tempDb.pragma('integrity_check', { simple: true })
        if (result !== 'ok') {
            return { valid: false, error: '数据库完整性检查失败' }
        }

        if (checkUserData) {
            // 检查是否有用户表
            const tables = tempDb.prepare(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
            ).all()
            if (tables.length === 0) {
                return { valid: false, error: '数据库中未找到用户表' }
            }
            // 检查是否有用户数据
            const countResult = tempDb.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
            const userCount = countResult?.count || 0
            if (userCount === 0) {
                return { valid: false, error: '数据库中没有用户数据' }
            }
            return { valid: true, userCount }
        }

        return { valid: true }
    } catch (error: any) {
        return { valid: false, error: `数据库验证失败: ${error.message}` }
    } finally {
        if (tempDb) {
            tempDb.close()
        }
    }
}

// 替换数据库文件（备份旧库 → 关闭连接 → 替换 → 重连）
export function replaceDatabaseFile(
    tempPath: string,
    options?: { cleanupWal?: boolean; waitMs?: number }
): ReplaceResult {
    const dbPath = path.join(process.cwd(), 'data', 'navigation.db')
    const backupPath = `${dbPath}.backup-${Date.now()}`
    const { cleanupWal = false, waitMs = 300 } = options || {}

    // 备份当前数据库文件（如果存在）
    if (fs.existsSync(dbPath)) {
        fs.copyFileSync(dbPath, backupPath)
    }

    // 关闭数据库连接
    closeDatabase()

    // 等待确保连接完全关闭
    if (waitMs > 0) {
        // Use a dummy sleep approach
        const start = Date.now()
        while (Date.now() - start < waitMs) {
            // busy wait
        }
    }

    // 删除旧数据库文件
    if (fs.existsSync(dbPath)) {
        if (cleanupWal) {
            if (fs.existsSync(dbPath + '-wal')) fs.unlinkSync(dbPath + '-wal')
            if (fs.existsSync(dbPath + '-shm')) fs.unlinkSync(dbPath + '-shm')
        }
        fs.unlinkSync(dbPath)
    }

    // 将验证过的临时文件移动为正式数据库文件
    fs.renameSync(tempPath, dbPath)

    // 重新初始化数据库连接
    reinitializeDatabase()

    return { backupPath }
}

// 清理残留的临时文件
export function cleanupTempFiles() {
    try {
        const dataDir = path.join(process.cwd(), 'data')
        const tempFiles = fs.readdirSync(dataDir)
            .filter(f => f.startsWith('navigation.db.temp-'))
        tempFiles.forEach(f => {
            try {
                fs.unlinkSync(path.join(dataDir, f))
            } catch {
                // 忽略删除失败
            }
        })
    } catch {
        // 忽略清理失败
    }
}

export async function saveDataToTemp(event: H3Event<EventHandlerRequest>) {
    // 获取上传的文件数据
    const body = await readRawBody(event, false)
    if (!body || !(body instanceof Buffer) || body.length === 0) {
        throw createError({ statusCode: 400, message: '没有接收到文件数据' })
    }

    // // 限制文件大小 (100MB)
    // if (body.length > 100 * 1024 * 1024) {
    //     throw createError({ statusCode: 400, message: '文件大小超过限制（最大 100MB）' })
    // }

    const dbPath = path.join(process.cwd(), 'data', 'navigation.db')
    const tempPath = `${dbPath}.temp-${Date.now()}`

    // 写入临时文件并验证（含用户表和数据检查）
    fs.writeFileSync(tempPath, body)
    return tempPath;
}
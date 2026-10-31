import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import { closeMainDb, reinitializeMainDb, getMainDbPath, isSqliteDriver } from '#server/db/client'
import { validateBackupData, type BackupFile } from '#server/db/repositories/backup'
import { H3Event, readRawBody, createError, type EventHandlerRequest } from 'h3'

export interface ValidateResult {
    valid: boolean
    error?: string
    userCount?: number
}

export interface ReplaceResult {
    backupPath: string
}

export type BackupFormat = 'sqlite' | 'json'

/** 备份文件数据（SQLite 原始文件 或 已解析的 JSON 备份） */
export interface ParsedBackup {
    format: BackupFormat
    /** SQLite 临时文件路径 */
    tempPath?: string
    /** JSON 解析结果 */
    json?: BackupFile
    userCount: number
}

/**
 * 探测上传文件是 SQLite 数据库还是 JSON 备份
 */
export function detectBackupFormat(filePath: string): BackupFormat | null {
    const fd = fs.openSync(filePath, 'r')
    try {
        const buffer = Buffer.alloc(64)
        const bytesRead = fs.readSync(fd, buffer, 0, 64, 0)
        const head = buffer.subarray(0, bytesRead)
        if (head.subarray(0, 16).toString('latin1') === 'SQLite format 3\u0000') {
            return 'sqlite'
        }
        const text = head.toString('utf8').trimStart()
        if (text.startsWith('{')) {
            return 'json'
        }
        return null
    } finally {
        fs.closeSync(fd)
    }
}

/** 解析并校验上传的备份文件（SQLite 或 JSON） */
export function parseBackupFile(tempPath: string): { valid: true; backup: ParsedBackup } | { valid: false; error: string } {
    const format = detectBackupFormat(tempPath)
    if (!format) {
        return { valid: false, error: '无法识别的备份文件格式（仅支持 .db 或 JSON 备份）' }
    }

    if (format === 'sqlite') {
        if (!isSqliteDriver()) {
            return { valid: false, error: 'Postgres 模式不支持 .db 文件恢复，请使用 JSON 备份' }
        }
        const validation = validateDatabaseFile(tempPath, true)
        if (!validation.valid) {
            return { valid: false, error: validation.error || '数据库文件无效' }
        }
        return { valid: true, backup: { format, tempPath, userCount: validation.userCount || 0 } }
    }

    // JSON 备份
    let parsed: unknown
    try {
        parsed = JSON.parse(fs.readFileSync(tempPath, 'utf8'))
    } catch (error: any) {
        return { valid: false, error: `JSON 解析失败: ${error.message}` }
    }
    const validation = validateBackupData(parsed)
    if (!validation.valid) {
        return { valid: false, error: validation.error || 'JSON 备份文件无效' }
    }
    return { valid: true, backup: { format, json: parsed as BackupFile, userCount: validation.userCount || 0 } }
}

// 验证上传的数据库文件（SQLite 专用）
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
                return { valid: false, error: '数据库中未找到空间表（users）' }
            }
            // 检查是否有用户数据
            const countResult = tempDb.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
            const userCount = countResult?.count || 0
            if (userCount === 0) {
                return { valid: false, error: '数据库中没有空间数据' }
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

// 替换数据库文件（备份旧库 → 关闭连接 → 替换 → 重连），仅 SQLite 模式
export function replaceDatabaseFile(
    tempPath: string,
    options?: { cleanupWal?: boolean; waitMs?: number }
): ReplaceResult {
    if (!isSqliteDriver()) {
        throw new Error('Postgres 模式不支持文件替换，请使用 JSON 备份恢复')
    }
    const dbPath = getMainDbPath()
    const backupPath = `${dbPath}.backup-${Date.now()}`
    const { cleanupWal = false, waitMs = 300 } = options || {}

    // 备份当前数据库文件（如果存在）
    if (fs.existsSync(dbPath)) {
        fs.copyFileSync(dbPath, backupPath)
    }

    // 关闭数据库连接
    closeMainDb()

    // 等待确保连接完全关闭
    if (waitMs > 0) {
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

    return { backupPath }
}

// 清理残留的临时文件
export function cleanupTempFiles() {
    try {
        const dbPath = getMainDbPath()
        const dataDir = path.dirname(dbPath)
        const prefix = path.basename(dbPath)
        const tempFiles = fs.readdirSync(dataDir)
            .filter(f => f.startsWith(`${prefix}.temp-`))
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

    const tempPath = `${getMainDbPath()}.temp-${Date.now()}`

    // 写入临时文件并验证
    fs.mkdirSync(path.dirname(tempPath), { recursive: true })
    fs.writeFileSync(tempPath, body)
    return tempPath;
}

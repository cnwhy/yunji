import { defineEventHandler, createError, readRawBody } from 'h3'
import fs from 'fs'
import path from 'path'
import { closeDatabase, reinitializeDatabase } from '../database'
import Database from 'better-sqlite3'
import { requireAdmin } from '../utils/auth'
import { clearAllSessions } from '../utils/session'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限（中间件已验证登录，这里只验证角色）
    requireAdmin(event)

    // 获取上传的文件数据
    const body = await readRawBody(event, false) // false 表示不转换为字符串
    if (!body) {
      throw createError({
        statusCode: 400,
        message: '没有接收到文件数据'
      })
    }
    
    const dbPath = path.join(process.cwd(), 'data', 'navigation.db')
    const backupPath = `${dbPath}.backup-${Date.now()}`
    const tempPath = `${dbPath}.temp-${Date.now()}`
    
    // 先写入临时文件进行验证
    fs.writeFileSync(tempPath, body)
    
    // 验证数据库文件是否有效
    let isValidDb = false
    let tempDb: any = null
    try {
      tempDb = new Database(tempPath)
      // 执行完整性检查
      const result = tempDb.pragma('integrity_check', { simple: true })
      isValidDb = result === 'ok'
    } catch (validationError: any) {
      console.error('数据库验证失败:', validationError.message)
      isValidDb = false
    } finally {
      if (tempDb) {
        tempDb.close()
      }
    }
    
    if (!isValidDb) {
      // 删除临时文件
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath)
      }
      throw new Error('上传的数据库文件无效或已损坏，请检查文件后重试')
    }
    
    // 验证通过，备份当前数据库文件
    if (fs.existsSync(dbPath)) {
      fs.copyFileSync(dbPath, backupPath)
    }
    
    // 关闭数据库连接
    closeDatabase()
    
    // 等待一小段时间确保连接完全关闭
    await new Promise(resolve => setTimeout(resolve, 200))
    
    // 删除旧数据库文件（如果存在）
    if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath)
    }
    
    // 将验证过的临时文件移动为正式数据库文件
    fs.renameSync(tempPath, dbPath)
    
    // 重新初始化数据库连接
    reinitializeDatabase()
    
    // 清除所有session，确保用户需要重新登录
    clearAllSessions()
    
    return { 
      success: true,
      message: '恢复成功，请刷新页面',
      backupPath: backupPath
    }
  } catch (error: any) {
    // 清理临时文件
    try {
      const dataDir = path.join(process.cwd(), 'data')
      const tempFiles = fs.readdirSync(dataDir)
        .filter(f => f.startsWith('navigation.db.temp-'))
      tempFiles.forEach(f => {
        try {
          fs.unlinkSync(path.join(dataDir, f))
        } catch (e) {
          // 忽略删除失败
        }
      })
    } catch (e) {
      // 忽略清理失败
    }
    
    // 确保在错误情况下也重新初始化数据库
    reinitializeDatabase()
    throw createError({
      statusCode: 500,
      message: `恢复失败: ${error.message}`
    })
  }
})

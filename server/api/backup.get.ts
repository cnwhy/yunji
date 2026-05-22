import { defineEventHandler, createError, sendStream } from 'h3'
import fs from 'fs'
import path from 'path'
import { closeDatabase, reinitializeDatabase } from '../database'
import { requireAdmin } from '../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限（中间件已验证登录，这里只验证角色）
    requireAdmin(event)

    const dbPath = path.join(process.cwd(), 'data', 'navigation.db')
    
    // 检查数据库文件是否存在
    if (!fs.existsSync(dbPath)) {
      throw createError({
        statusCode: 404,
        message: '数据库文件不存在'
      })
    }
    
    // 关闭数据库连接，确保 WAL 文件合并到主数据库
    closeDatabase()
    
    // 等待一小段时间确保连接完全关闭
    await new Promise(resolve => setTimeout(resolve, 200))
    
    // 设置响应头
    const timestamp = Date.now()
    event.node.res.setHeader('Content-Type', 'application/octet-stream')
    event.node.res.setHeader('Content-Disposition', `attachment; filename="navigation-${timestamp}.db"`)
    event.node.res.setHeader('Content-Length', fs.statSync(dbPath).size.toString())
    
    // 创建可读流并发送
    const fileStream = fs.createReadStream(dbPath)
    
    // 发送完成后重新初始化数据库
    fileStream.on('end', () => {
      reinitializeDatabase()
    })
    
    fileStream.on('error', () => {
      reinitializeDatabase()
    })
    
    return sendStream(event, fileStream)
  } catch (error: any) {
    // 确保在错误情况下也重新初始化数据库
    reinitializeDatabase()
    throw createError({
      statusCode: 500,
      message: `备份失败: ${error.message}`
    })
  }
})

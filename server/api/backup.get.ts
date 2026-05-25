import { defineEventHandler, createError, sendStream, getCookie } from 'h3'
import fs from 'fs'
import path from 'path'
// import { closeDatabase, reinitializeDatabase } from '../database'
import { requireAdmin } from '../utils/auth'
import { execute } from '../database'
import { tmpdir } from 'os'; // 导入 os 模块的 tmpdir 方法


const backupData = () => {
  const timestamp = new Date().toISOString().replace(/[:.\-]/g, '');
  const backupFileName = `backup-${timestamp}.db`;
  const backupFilePath = path.join(tmpdir(), backupFileName);
  execute(`VACUUM INTO ?`, [backupFilePath]);
  console.log(`[Backup] Created backup file: ${backupFilePath}`)
  return backupFilePath;
}


export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限(中间件已验证登录,这里只验证角色)
    requireAdmin(event)

    // const dbPath = path.join(process.cwd(), 'data', 'navigation.db')
    const tempDbPath = backupData();
    const filename = path.parse(tempDbPath).name
    // console.log(path.parse(tempDbPath))
    // 设置响应头
    event.node.res.setHeader('Content-Type', 'application/octet-stream')
    event.node.res.setHeader('Content-Disposition', `attachment; filename="${filename}.db"`)
    event.node.res.setHeader('Content-Length', fs.statSync(tempDbPath).size.toString())
    
    // 创建可读流并发送
    const fileStream = fs.createReadStream(tempDbPath)
    
    // 无论成功还是失败,都要重新初始化数据库
    const cleanup = () => {
      // console.log(`[Backup] Reinitializing database...`)
    }
    
    // fileStream.on('end', cleanup)
    fileStream.on('error', cleanup)
    
    return sendStream(event, fileStream)
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `备份失败: ${error.message}`
    })
  }
})

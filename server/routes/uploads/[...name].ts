import { defineEventHandler, createError, getRequestHeader, setResponseHeader } from 'h3'
import { promises as fs } from 'fs'
import { resolve } from 'path'

const UPLOADS_DIR = resolve('./data/uploads')

export default defineEventHandler(async (event) => {
  // 获取文件路径
  const path = event.path || ''
  
  // 移除 /uploads/ 前缀
  const relativePath = path.replace(/^\/uploads\//, '')
  
  if (!relativePath || relativePath.includes('..')) {
    throw createError({ statusCode: 403, message: 'Forbidden' })
  }

  const filePath = resolve(UPLOADS_DIR, relativePath)

  // 安全检查：确保解析后的路径仍在 data/uploads 内
  if (!filePath.startsWith(UPLOADS_DIR)) {
    throw createError({ statusCode: 403, message: 'Forbidden' })
  }

  try {
    // 检查文件是否存在
    await fs.access(filePath)

    // 读取文件
    const data = await fs.readFile(filePath)

    // 根据扩展名设置 Content-Type
    const ext = relativePath.split('.').pop()?.toLowerCase()
    const mimeTypes: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml'
    }

    setResponseHeader(event, 'Content-Type', mimeTypes[ext || ''] || 'application/octet-stream')
    setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000')

    return data
  } catch {
    throw createError({ statusCode: 404, message: '文件未找到' })
  }
})

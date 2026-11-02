import { defineEventHandler, createError, setResponseHeader } from 'h3'
import { readUpload } from '../../utils/storage'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  // 获取文件路径
  const requestPath = event.path || ''

  // 移除 /uploads/ 前缀
  const relativePath = requestPath.replace(/^\/uploads\//, '')

  if (!relativePath || relativePath.includes('..')) {
    throw createError({ statusCode: 403, message: 'Forbidden' })
  }

  // 运行时自动选择存储：Workers → R2 binding，本地/Docker → data/uploads
  const stored = await readUpload(relativePath)
  if (!stored) {
    throw createError({ statusCode: 404, message: tServer(event, 'server.routes.fileNotFound') })
  }

  setResponseHeader(event, 'Content-Type', stored.contentType)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000')

  return stored.data
})

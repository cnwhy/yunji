import { defineEventHandler, readMultipartFormData, createError } from 'h3'
import { extname } from 'node:path'
import { requireSessionUser } from '#server/utils'
import { saveUpload } from '../utils/storage'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    // 背景上传：登录用户可为自己空间上传
    requireSessionUser(event)

    // 读取上传的文件
    const body = await readMultipartFormData(event)
    if (!body || body.length === 0) {
      throw createError({ statusCode: 400, message: tServer(event, 'server.upload.imageRequired') })
    }

    const file = body[0]
    if (!file || !file.filename) {
      throw createError({ statusCode: 400, message: tServer(event, 'server.upload.invalidFile') })
    }

    // 验证文件类型
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
    if (!allowedTypes.includes(file.type as string)) {
      throw createError({ statusCode: 400, message: tServer(event, 'server.upload.imageFormat') })
    }

    // 验证文件大小（最大 5MB）
    const MAX_SIZE = 5 * 1024 * 1024
    if (file.data.length > MAX_SIZE) {
      throw createError({ statusCode: 400, message: tServer(event, 'server.upload.imageSize') })
    }

    // 生成唯一文件名
    const ext = extname(file.filename) || '.jpg'
    const timestamp = Date.now()
    const randomStr = Math.random().toString(36).substring(2, 8)
    const filename = `${timestamp}-${randomStr}${ext}`

    // 保存文件：Workers → R2，本地/Docker → data/uploads
    await saveUpload(filename, new Uint8Array(file.data), file.type)

    // 返回可访问的 URL
    return {
      url: `/uploads/${filename}`,
      filename
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.upload.uploadFailed', { error: error.message })
    })
  }
})

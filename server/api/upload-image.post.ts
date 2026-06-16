import { defineEventHandler, readMultipartFormData, createError } from 'h3'
import { promises as fs } from 'fs'
import { resolve, extname } from 'path'
import { requireAdmin } from '#server/utils'

const UPLOADS_DIR = resolve('./data/uploads')

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    // 确保上传目录存在
    await fs.mkdir(UPLOADS_DIR, { recursive: true })

    // 读取上传的文件
    const body = await readMultipartFormData(event)
    if (!body || body.length === 0) {
      throw createError({ statusCode: 400, message: '请选择要上传的图片' })
    }

    const file = body[0]
    if (!file || !file.filename) {
      throw createError({ statusCode: 400, message: '无效的文件' })
    }

    // 验证文件类型
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
    if (!allowedTypes.includes(file.type as string)) {
      throw createError({ statusCode: 400, message: '仅支持上传 JPG、PNG、GIF、WebP、SVG 格式的图片' })
    }

    // 验证文件大小（最大 5MB）
    const MAX_SIZE = 5 * 1024 * 1024
    if ((file.data as Buffer).length > MAX_SIZE) {
      throw createError({ statusCode: 400, message: '图片大小不能超过 5MB' })
    }

    // 生成唯一文件名
    const ext = extname(file.filename) || '.jpg'
    const timestamp = Date.now()
    const randomStr = Math.random().toString(36).substring(2, 8)
    const filename = `${timestamp}-${randomStr}${ext}`
    const filePath = resolve(UPLOADS_DIR, filename)

    // 保存文件
    await fs.writeFile(filePath, file.data as Buffer)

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
      message: `上传失败: ${error.message}`
    })
  }
})

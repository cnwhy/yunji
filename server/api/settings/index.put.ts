import { defineEventHandler, readBody, createError } from 'h3'
import { upsertSettings } from '#server/db/repositories/settings'
import { requireAdmin } from '#server/utils'

export default defineEventHandler(async (event) => {
  try {
    // 验证管理员权限
    requireAdmin(event)

    const body = await readBody<Record<string, string>>(event)
    if (!body || Object.keys(body).length === 0) {
      throw createError({ statusCode: 400, message: '设置数据不能为空' })
    }

    // 批量 upsert 并返回更新后的所有设置
    return await upsertSettings(body)
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `保存设置失败: ${error.message}`
    })
  }
})

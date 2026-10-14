import { defineEventHandler, createError, readBody } from 'h3'
import {
  siteExists,
  updateSite,
  replaceSiteUrls,
  type SiteUrlInput
} from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    // 验证网站是否属于当前用户
    if (!(await siteExists(id, user.userId))) {
      throw createError({
        statusCode: 403,
        message: 'Forbidden'
      })
    }

    const body = await readBody(event)
    const { name, categoryId, icon, remark, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    // 更新网站
    await updateSite(id, user.userId, {
      name: name.trim(),
      category_id: categoryId || null,
      icon: icon || '',
      remark: remark || ''
    })

    // 用新的 URL 整体替换
    await replaceSiteUrls(id, user.userId, (urls || []) as SiteUrlInput[], () => crypto.randomUUID())

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新网站失败: ${error.message}`
    })
  }
})

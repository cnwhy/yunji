import { defineEventHandler, createError, readBody } from 'h3'
import {
  getMaxSiteSortOrder,
  createSite,
  insertSiteUrls,
  type SiteUrlInput
} from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'
import { optimizeIconDataUrl } from '#server/utils/icon-to-dataurl'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const body = await readBody(event)
    const { name, categoryId, remark, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error(tServer(event, 'server.sites.nameRequired'))
    }

    // 用户粘贴的 data URL 图标可能过大，超限的压缩后再入库
    let icon = typeof body.icon === 'string' ? body.icon : ''
    if (icon.startsWith('data:image/')) {
      icon = await optimizeIconDataUrl(icon)
    }

    const id = crypto.randomUUID()

    // 获取当前分类中最大的 sort_order，新站点的排序值为最大值 + 100
    const maxSortOrder = await getMaxSiteSortOrder(user.userId, categoryId || null)
    const sortOrder = maxSortOrder + 100

    // 插入网站
    await createSite({
      id,
      name: name.trim(),
      category_id: categoryId || null,
      icon: icon || '',
      sort_order: sortOrder,
      remark: remark || '',
      user_id: user.userId
    })

    // 插入 URL
    if (urls && urls.length > 0) {
      await insertSiteUrls(id, user.userId, urls as SiteUrlInput[], () => crypto.randomUUID())
    }

    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.sites.createFailed', { error: error.message })
    })
  }
})

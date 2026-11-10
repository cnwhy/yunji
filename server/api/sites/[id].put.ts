import { defineEventHandler, createError, readBody } from 'h3'
import {
  siteExists,
  updateSite,
  replaceSiteUrls,
  type SiteUrlInput
} from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'
import { optimizeIconDataUrl } from '#server/utils/icon-to-dataurl'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

    // 验证网站是否属于当前用户
    if (!(await siteExists(id, user.userId))) {
      throw createError({
        statusCode: 403,
        message: tServer(event, 'server.forbidden')
      })
    }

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
    if (error.statusCode) throw error
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.sites.updateFailed', { error: error.message })
    })
  }
})

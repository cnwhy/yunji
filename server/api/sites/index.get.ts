import { defineEventHandler, createError } from 'h3'
import { listSitesWithCategories, listSiteUrls } from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    // 获取当前用户的网站
    const sites = await listSitesWithCategories(user.userId)

    // 获取当前用户的 URL
    const urls = await listSiteUrls(user.userId)

    // 组装数据
    return sites.map((row) => {
      const siteUrls = urls
        .filter((url) => url.site_id === row.id)
        .map((url) => ({
          environment_id: url.environment_id,
          url: url.url
        }))

      return {
        id: row.id,
        name: row.name,
        icon: row.icon,
        category_id: row.category_id,
        sort_order: row.sort_order,
        remark: row.remark || '',
        category: { name: row.category_name },
        site_urls: siteUrls
      }
    })
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载网站失败: ${error.message}`
    })
  }
})

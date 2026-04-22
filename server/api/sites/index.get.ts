import { defineEventHandler, createError } from 'h3'
import db from '../../database'

export default defineEventHandler(async () => {
  try {
    // 获取所有网站
    const sitesResult = await db.execute({
      sql: `
        SELECT s.id, s.name, s.icon, s.category_id, s.sort_order, c.name as category_name
        FROM sites s
        LEFT JOIN categories c ON s.category_id = c.id
        ORDER BY s.sort_order
      `,
      args: []
    })

    // 获取所有 URL
    const urlsResult = await db.execute({
      sql: 'SELECT site_id, environment_id, url FROM site_urls',
      args: []
    })

    // 组装数据
    const sites = sitesResult.rows.map((row: any) => {
      const siteUrls = urlsResult.rows
        .filter((url: any) => url.site_id === row.id)
        .map((url: any) => ({
          environment_id: url.environment_id,
          url: url.url
        }))

      return {
        id: row.id,
        name: row.name,
        icon: row.icon,
        category_id: row.category_id,
        sort_order: row.sort_order,
        category: { name: row.category_name },
        site_urls: siteUrls
      }
    })

    return sites
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载网站失败: ${error.message}`
    })
  }
})

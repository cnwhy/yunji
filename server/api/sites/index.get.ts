import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'

export default defineEventHandler(() => {
  try {
    // 获取所有网站
    const sites = queryAll(`
      SELECT s.id, s.name, s.icon, s.category_id, s.sort_order, s.remark, c.name as category_name
      FROM sites s
      LEFT JOIN categories c ON s.category_id = c.id
      ORDER BY s.sort_order
    `)

    // 获取所有 URL
    const urls = queryAll('SELECT site_id, environment_id, url FROM site_urls')

    // 组装数据
    return sites.map((row: any) => {
      const siteUrls = urls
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

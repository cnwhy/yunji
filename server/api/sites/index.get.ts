import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'
import { requireAuth } from '../../utils/auth'

export default defineEventHandler((event) => {
  try {
    const user = requireAuth(event)

    // 获取当前用户的网站
    const sites = queryAll(`
      SELECT s.id, s.name, s.icon, s.category_id, s.sort_order, s.remark, c.name as category_name
      FROM sites s
      LEFT JOIN categories c ON s.category_id = c.id
      WHERE s.user_id = ?
      ORDER BY s.sort_order
    `, [user.userId])

    // 获取当前用户的 URL
    const urls = queryAll('SELECT site_id, environment_id, url FROM site_urls WHERE user_id = ?', [user.userId])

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

import { defineEventHandler, createError, readBody } from 'h3'
import db from '../database'

export default defineEventHandler(async (event) => {
  try {
    const data = await readBody(event)
    
    if (!data.categories || !data.sites) {
      throw new Error('无效的备份文件格式')
    }

    // 清空现有数据
    await Promise.all([
      db.execute({ sql: 'DELETE FROM site_urls', args: [] }),
      db.execute({ sql: 'DELETE FROM sites', args: [] }),
      db.execute({ sql: 'DELETE FROM categories', args: [] }),
      db.execute({ sql: 'DELETE FROM environments', args: [] })
    ])

    // 导入新数据
    if (data.environments?.length) {
      for (const env of data.environments) {
        await db.execute({
          sql: 'INSERT OR REPLACE INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)',
          args: [env.id, env.name, env.color, env.sort_order]
        })
      }
    }

    if (data.categories?.length) {
      for (const cat of data.categories) {
        await db.execute({
          sql: 'INSERT OR REPLACE INTO categories (id, name, sort_order) VALUES (?, ?, ?)',
          args: [cat.id, cat.name, cat.sort_order]
        })
      }
    }

    if (data.sites?.length) {
      for (const site of data.sites) {
        await db.execute({
          sql: 'INSERT OR REPLACE INTO sites (id, name, icon, category_id, sort_order) VALUES (?, ?, ?, ?, ?)',
          args: [site.id, site.name, site.icon, site.category_id, site.sort_order]
        })
      }
    }

    if (data.site_urls?.length) {
      for (const url of data.site_urls) {
        await db.execute({
          sql: 'INSERT OR REPLACE INTO site_urls (id, site_id, environment_id, url) VALUES (?, ?, ?, ?)',
          args: [url.id, url.site_id, url.environment_id, url.url]
        })
      }
    }

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `导入失败: ${error.message}`
    })
  }
})

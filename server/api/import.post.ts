import { defineEventHandler, createError, readBody } from 'h3'
import { execute, transaction } from '../database'

export default defineEventHandler(async (event) => {
  try {
    const data = await readBody(event)
    
    if (!data.categories || !data.sites) {
      throw new Error('无效的备份文件格式')
    }

    // 使用事务清空并导入数据
    const importData = transaction(() => {
      // 清空现有数据
      execute('DELETE FROM site_urls')
      execute('DELETE FROM sites')
      execute('DELETE FROM categories')
      execute('DELETE FROM environments')

      // 导入新数据
      if (data.environments?.length) {
        for (const env of data.environments) {
          execute('INSERT OR REPLACE INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)',
            [env.id, env.name, env.color, env.sort_order])
        }
      }

      if (data.categories?.length) {
        for (const cat of data.categories) {
          execute('INSERT OR REPLACE INTO categories (id, name, sort_order) VALUES (?, ?, ?)',
            [cat.id, cat.name, cat.sort_order])
        }
      }

      if (data.sites?.length) {
        for (const site of data.sites) {
          execute('INSERT OR REPLACE INTO sites (id, name, icon, category_id, sort_order) VALUES (?, ?, ?, ?, ?)',
            [site.id, site.name, site.icon, site.category_id, site.sort_order])
        }
      }

      if (data.site_urls?.length) {
        for (const url of data.site_urls) {
          execute('INSERT OR REPLACE INTO site_urls (id, site_id, environment_id, url) VALUES (?, ?, ?, ?)',
            [url.id, url.site_id, url.environment_id, url.url])
        }
      }
    })

    importData()

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `导入失败: ${error.message}`
    })
  }
})

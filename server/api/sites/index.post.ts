import { defineEventHandler, createError, readBody } from 'h3'
import db from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { name, categoryId, icon, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    const id = crypto.randomUUID()
    
    // 插入网站
    await db.execute({
      sql: 'INSERT INTO sites (id, name, category_id, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
      args: [id, name.trim(), categoryId || null, icon || '', 100]
    })

    // 插入 URL
    if (urls && urls.length > 0) {
      for (const u of urls) {
        await db.execute({
          sql: 'INSERT INTO site_urls (id, site_id, environment_id, url) VALUES (?, ?, ?, ?)',
          args: [crypto.randomUUID(), id, u.environment_id, u.url]
        })
      }
    }

    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建网站失败: ${error.message}`
    })
  }
})

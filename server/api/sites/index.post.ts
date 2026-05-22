import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryAll } from '../../database'
import { requireAuth } from '../../utils/auth'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const body = await readBody(event)
    const { name, categoryId, icon, remark, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    const id = crypto.randomUUID()
    
    // 获取当前分类中最大的 sort_order
    let maxSortOrder = 0
    if (categoryId) {
      const result = queryAll(
        'SELECT MAX(sort_order) as max_order FROM sites WHERE category_id = ? AND user_id = ?',
        [categoryId, user.userId]
      )
      maxSortOrder = result[0]?.max_order || 0
    } else {
      // 未分类的站点
      const result = queryAll(
        'SELECT MAX(sort_order) as max_order FROM sites WHERE category_id IS NULL AND user_id = ?',
        [user.userId]
      )
      maxSortOrder = result[0]?.max_order || 0
    }
    
    // 新站点的排序值为最大�?+ 100
    const sortOrder = maxSortOrder + 100
    
    // 插入网站
    execute('INSERT INTO sites (id, name, category_id, icon, sort_order, remark, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)', 
      [id, name.trim(), categoryId || null, icon || '', sortOrder, remark || '', user.userId])

    // 插入 URL
    if (urls && urls.length > 0) {
      for (const u of urls) {
        execute('INSERT INTO site_urls (id, site_id, environment_id, url, user_id) VALUES (?, ?, ?, ?, ?)',
          [crypto.randomUUID(), id, u.environment_id, u.url, user.userId])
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

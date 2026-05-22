import { defineEventHandler, createError, readBody } from 'h3'
import { execute, queryOne } from '../../database'
import { requireAuth } from '../../utils/auth'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    // 验证网站是否属于当前用户
    const site = queryOne('SELECT id FROM sites WHERE id = ? AND user_id = ?', [id, user.userId])
    if (!site) {
      throw createError({
        statusCode: 403,
        message: 'Forbidden'
      })
    }
    
    const body = await readBody(event)
    const { name, categoryId, icon, remark, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    // 更新网站
    execute('UPDATE sites SET name = ?, category_id = ?, icon = ?, remark = ? WHERE id = ? AND user_id = ?',
      [name.trim(), categoryId || null, icon || '', remark || '', id, user.userId])

    // 删除旧的 URL
    execute('DELETE FROM site_urls WHERE site_id = ? AND user_id = ?', [id, user.userId])

    // 插入新的 URL
    if (urls && urls.length > 0) {
      for (const u of urls) {
        execute('INSERT INTO site_urls (id, site_id, environment_id, url, user_id) VALUES (?, ?, ?, ?, ?)',
          [crypto.randomUUID(), id, u.environment_id, u.url, user.userId])
      }
    }

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新网站失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    const body = await readBody(event)
    const { name, categoryId, icon, remark, urls } = body

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    // 更新网站
    execute('UPDATE sites SET name = ?, category_id = ?, icon = ?, remark = ? WHERE id = ?',
      [name.trim(), categoryId || null, icon || '', remark || '', id])

    // 删除旧的 URL
    execute('DELETE FROM site_urls WHERE site_id = ?', [id])

    // 插入新的 URL
    if (urls && urls.length > 0) {
      for (const u of urls) {
        execute('INSERT INTO site_urls (id, site_id, environment_id, url) VALUES (?, ?, ?, ?)',
          [crypto.randomUUID(), id, u.environment_id, u.url])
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

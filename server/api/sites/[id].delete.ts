import { defineEventHandler, createError } from 'h3'
import { execute } from '../../database'
import { requireAuth } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    // 先删除关联的 URL
    execute('DELETE FROM site_urls WHERE site_id = ? AND user_id = ?', [id, user.userId])
    
    // 再删除网站
    execute('DELETE FROM sites WHERE id = ? AND user_id = ?', [id, user.userId])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除网站失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError } from 'h3'
import { execute } from '../../database'
import { requireAuth } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    execute('DELETE FROM categories WHERE id = ? AND user_id = ?', [id, user.userId])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除失败: ${error.message}`
    })
  }
})

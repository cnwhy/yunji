import { defineEventHandler, createError } from 'h3'
import { execute } from '../../database'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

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

import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../../database'
import { requireAuth } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    const body = await readBody(event)
    const { category_id, sort_order } = body
    
    execute('UPDATE sites SET category_id = ?, sort_order = ? WHERE id = ? AND user_id = ?',
      [category_id || null, sort_order, id, user.userId])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `移动站点失败: ${error.message}`
    })
  }
})

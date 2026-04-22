import { defineEventHandler, createError, readBody } from 'h3'
import db from '../../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    const body = await readBody(event)
    const { category_id, sort_order } = body
    
    await db.execute({
      sql: 'UPDATE sites SET category_id = ?, sort_order = ? WHERE id = ?',
      args: [category_id || null, sort_order, id]
    })
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `移动站点失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError } from 'h3'
import db from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    await db.execute({
      sql: 'DELETE FROM categories WHERE id = ?',
      args: [id]
    })
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除失败: ${error.message}`
    })
  }
})

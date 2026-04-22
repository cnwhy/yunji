import { defineEventHandler, createError } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    execute('DELETE FROM categories WHERE id = ?', [id])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除失败: ${error.message}`
    })
  }
})

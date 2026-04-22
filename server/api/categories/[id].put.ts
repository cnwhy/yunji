import { defineEventHandler, createError, readBody } from 'h3'
import db from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    const body = await readBody(event)
    const { name } = body
    
    await db.execute({
      sql: 'UPDATE categories SET name = ? WHERE id = ?',
      args: [name, id]
    })
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新失败: ${error.message}`
    })
  }
})

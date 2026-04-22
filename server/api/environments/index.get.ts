import { defineEventHandler, createError } from 'h3'
import db from '../../database'

export default defineEventHandler(async () => {
  try {
    const result = await db.execute({
      sql: 'SELECT id, name, color, sort_order FROM environments ORDER BY sort_order',
      args: []
    })
    
    return result.rows
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载环境失败: ${error.message}`
    })
  }
})

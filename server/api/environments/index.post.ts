import { defineEventHandler, createError, readBody } from 'h3'
import db from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { name, color, sort_order } = body
    
    const id = crypto.randomUUID()
    
    await db.execute({
      sql: 'INSERT INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)',
      args: [id, name, color, sort_order]
    })
    
    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建环境失败: ${error.message}`
    })
  }
})

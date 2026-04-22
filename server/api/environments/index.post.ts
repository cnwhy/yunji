import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { name, color, sort_order } = body
    
    const id = crypto.randomUUID()
    
    execute('INSERT INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)', [id, name, color, sort_order])
    
    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建环境失败: ${error.message}`
    })
  }
})

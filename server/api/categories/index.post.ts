import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { name, sort_order, color } = body
    
    const id = crypto.randomUUID()
    
    if (color) {
      // 创建环境
      execute('INSERT INTO environments (id, name, color, sort_order) VALUES (?, ?, ?, ?)', [id, name, color, sort_order])
    } else {
      // 创建分类
      execute('INSERT INTO categories (id, name, sort_order) VALUES (?, ?, ?)', [id, name, sort_order])
    }
    
    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建失败: ${error.message}`
    })
  }
})

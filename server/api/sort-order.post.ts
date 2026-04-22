import { defineEventHandler, createError, readBody } from 'h3'
import db from '../database'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { table, items } = body
    
    // 批量更新排序
    for (let index = 0; index < items.length; index++) {
      const item = items[index]
      const sortOrder = index * 100
      
      await db.execute({
        sql: `UPDATE ${table} SET sort_order = ? WHERE id = ?`,
        args: [sortOrder, item.id]
      })
    }
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新排序失败: ${error.message}`
    })
  }
})

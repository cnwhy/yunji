import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../database'
import { requireAuth } from '../utils/auth'

export default defineEventHandler(async (event) => {
  try {
    const user = requireAuth(event)

    const body = await readBody(event)
    const { table, items } = body
    
    // 批量更新排序
    for (let index = 0; index < items.length; index++) {
      const item = items[index]
      const sortOrder = index * 100
      
      execute(`UPDATE ${table} SET sort_order = ? WHERE id = ? AND user_id = ?`, [sortOrder, item.id, user.userId])
    }
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新排序失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'
import { requireAuth } from '../../utils/auth'

export default defineEventHandler((event) => {
  try {
    const user = requireAuth(event)
    return queryAll('SELECT id, name, sort_order FROM categories WHERE user_id = ? ORDER BY sort_order', [user.userId])
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载分类失败: ${error.message}`
    })
  }
})

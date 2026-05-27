import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'
import { requireAuth } from '#server/utils'

export default defineEventHandler((event) => {
  const user = requireAuth(event)
  try {
    return queryAll('SELECT id, name, color, sort_order FROM environments WHERE user_id = ? ORDER BY sort_order', [user.userId])
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载环境失败: ${error.message}`
    })
  }
})

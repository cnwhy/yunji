import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'

export default defineEventHandler(() => {
  try {
    return queryAll('SELECT id, name, sort_order FROM categories ORDER BY sort_order')
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载分类失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../../database'

export default defineEventHandler(() => {
  try {
    return queryAll('SELECT id, name, color, sort_order FROM environments ORDER BY sort_order')
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载环境失败: ${error.message}`
    })
  }
})

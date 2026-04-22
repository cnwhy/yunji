import { defineEventHandler, createError } from 'h3'
import db from '../../database'

export default defineEventHandler(() => {
  try {
    const stmt = db.prepare('SELECT id, name, sort_order FROM categories ORDER BY sort_order')
    return stmt.all()
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载分类失败: ${error.message}`
    })
  }
})

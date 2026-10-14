import { defineEventHandler, createError } from 'h3'
import { listCategories } from '#server/db/repositories/categories'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {
    return await listCategories(user.userId)
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载分类失败: ${error.message}`
    })
  }
})

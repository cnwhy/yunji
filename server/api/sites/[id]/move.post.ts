import { defineEventHandler, createError, readBody } from 'h3'
import { moveSite } from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    const body = await readBody(event)
    const { category_id, sort_order } = body

    await moveSite(id, user.userId, {
      category_id: category_id || null,
      sort_order
    })

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `移动站点失败: ${error.message}`
    })
  }
})

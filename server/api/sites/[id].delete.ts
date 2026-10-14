import { defineEventHandler, createError } from 'h3'
import { deleteSite } from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    await deleteSite(id, user.userId)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除网站失败: ${error.message}`
    })
  }
})

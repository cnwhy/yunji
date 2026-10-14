import { defineEventHandler, createError, readBody } from 'h3'
import { renameCategory } from '#server/db/repositories/categories'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    const body = await readBody(event)
    const { name } = body

    await renameCategory(id, user.userId, name)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新失败: ${error.message}`
    })
  }
})

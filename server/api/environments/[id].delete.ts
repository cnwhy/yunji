import { defineEventHandler, createError } from 'h3'
import { deleteEnvironment } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    await deleteEnvironment(id, user.userId)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除环境失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { updateEnvironment } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')

    const body = await readBody(event)
    const { name, color } = body

    await updateEnvironment(id, user.userId, { name, color })

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新环境失败: ${error.message}`
    })
  }
})

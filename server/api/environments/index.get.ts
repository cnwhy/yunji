import { defineEventHandler, createError } from 'h3'
import { listEnvironments } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {
    return await listEnvironments(user.userId)
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `加载环境失败: ${error.message}`
    })
  }
})

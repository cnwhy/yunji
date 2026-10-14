import { defineEventHandler, createError, readBody } from 'h3'
import { createEnvironment } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const body = await readBody(event)
    const { name, color, sort_order } = body

    const id = crypto.randomUUID()

    await createEnvironment({ id, name, color, sort_order, user_id: user.userId })

    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建环境失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { createCategory } from '#server/db/repositories/categories'
import { createEnvironment } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const body = await readBody(event)
    const { name, sort_order, color } = body

    const id = crypto.randomUUID()

    if (color) {
      // 创建环境
      await createEnvironment({ id, name, color, sort_order, user_id: user.userId })
    } else {
      // 创建分类
      await createCategory({ id, name, sort_order, user_id: user.userId })
    }

    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建失败: ${error.message}`
    })
  }
})

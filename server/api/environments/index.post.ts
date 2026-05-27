import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../database'
import { requireAuth } from '#server/utils'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const body = await readBody(event)
    const { name, color, sort_order } = body
    
    const id = crypto.randomUUID()
    
    execute('INSERT INTO environments (id, name, color, sort_order, user_id) VALUES (?, ?, ?, ?, ?)', [id, name, color, sort_order, user.userId])
    
    return { id }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `创建环境失败: ${error.message}`
    })
  }
})

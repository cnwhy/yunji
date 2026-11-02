import { defineEventHandler, createError, readBody } from 'h3'
import { moveSite } from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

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
      message: tServer(event, 'server.crud.moveSiteFailed', { error: error.message })
    })
  }
})

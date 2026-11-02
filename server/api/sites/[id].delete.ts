import { defineEventHandler, createError } from 'h3'
import { deleteSite } from '#server/db/repositories/sites'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

    await deleteSite(id, user.userId)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.crud.deleteSiteFailed', { error: error.message })
    })
  }
})

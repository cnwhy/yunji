import { defineEventHandler, createError } from 'h3'
import { deleteCategory } from '#server/db/repositories/categories'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

    await deleteCategory(id, user.userId)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.crud.deleteFailed', { error: error.message })
    })
  }
})

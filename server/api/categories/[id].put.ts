import { defineEventHandler, createError, readBody } from 'h3'
import { renameCategory } from '#server/db/repositories/categories'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

    const body = await readBody(event)
    const { name } = body

    await renameCategory(id, user.userId, name)

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.crud.updateFailed', { error: error.message })
    })
  }
})

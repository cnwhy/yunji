import { defineEventHandler, createError, readBody } from 'h3'
import { updateEnvironment } from '#server/db/repositories/environments'
import { requireAuth } from '#server/utils'
import { tServer } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {

    const id = event.context.params?.id
    if (!id) throw new Error(tServer(event, 'server.missingId'))

    const body = await readBody(event)
    const { name, color } = body

    await updateEnvironment(id, user.userId, { name, color })

    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.crud.updateEnvFailed', { error: error.message })
    })
  }
})

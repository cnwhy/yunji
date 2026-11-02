import { defineEventHandler, createError, readBody } from 'h3'
import { analyzeIcon } from '#server/utils/icon-analyzer'
import { tServer, localizeIconError } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const icon = await analyzeIcon(body?.url, body?.preferredSize)
    return { icon }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.icon.analyzeFailed', { error: localizeIconError(event, error.message) })
    })
  }
})

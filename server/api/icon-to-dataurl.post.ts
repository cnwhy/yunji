import { defineEventHandler, createError, readBody } from 'h3'
import { convertIconToDataUrl } from '#server/utils/icon-to-dataurl'
import { tServer, localizeIconError } from '#server/utils/i18n'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    return await convertIconToDataUrl(body?.url)
  } catch (error: any) {
    console.error('[Icon to DataURL] 错误:', error.message)
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.icon.convertFailed', { error: localizeIconError(event, error.message) })
    })
  }
})

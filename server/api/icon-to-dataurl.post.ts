import { defineEventHandler, createError, readBody } from 'h3'
import { convertIconToDataUrl } from '#server/utils/icon-to-dataurl'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    return await convertIconToDataUrl(body?.url)
  } catch (error: any) {
    console.error('[Icon to DataURL] 错误:', error.message)
    throw createError({
      statusCode: 500,
      message: `转换图标失败: ${error.message}`
    })
  }
})

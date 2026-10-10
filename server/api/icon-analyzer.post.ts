import { defineEventHandler, createError, readBody } from 'h3'
import { analyzeIcon } from '#server/utils/icon-analyzer'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const icon = await analyzeIcon(body?.url, body?.preferredSize)
    return { icon }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `分析图标失败: ${error.message}`
    })
  }
})

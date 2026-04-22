import { defineEventHandler, createError } from 'h3'
import { queryAll } from '../database'

export default defineEventHandler(() => {
  try {
    const categories = queryAll('SELECT * FROM categories ORDER BY sort_order')
    const environments = queryAll('SELECT * FROM environments ORDER BY sort_order')
    const sites = queryAll('SELECT * FROM sites ORDER BY sort_order')
    const site_urls = queryAll('SELECT * FROM site_urls')

    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      categories,
      environments,
      sites,
      site_urls
    }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `导出失败: ${error.message}`
    })
  }
})

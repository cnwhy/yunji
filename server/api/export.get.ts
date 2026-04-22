import { defineEventHandler, createError } from 'h3'
import db from '../database'

export default defineEventHandler(async () => {
  try {
    const [cats, envs, sites, urls] = await Promise.all([
      db.execute({ sql: 'SELECT * FROM categories ORDER BY sort_order', args: [] }),
      db.execute({ sql: 'SELECT * FROM environments ORDER BY sort_order', args: [] }),
      db.execute({ sql: 'SELECT * FROM sites ORDER BY sort_order', args: [] }),
      db.execute({ sql: 'SELECT * FROM site_urls', args: [] })
    ])

    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      categories: cats.rows,
      environments: envs.rows,
      sites: sites.rows,
      site_urls: urls.rows
    }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `导出失败: ${error.message}`
    })
  }
})

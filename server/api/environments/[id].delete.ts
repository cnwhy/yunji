import { defineEventHandler, createError } from 'h3'
import db from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    // 先删除相关的 URL
    await db.execute({
      sql: 'DELETE FROM site_urls WHERE environment_id = ?',
      args: [id]
    })
    
    // 再删除环境
    await db.execute({
      sql: 'DELETE FROM environments WHERE id = ?',
      args: [id]
    })
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除环境失败: ${error.message}`
    })
  }
})

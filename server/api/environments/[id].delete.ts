import { defineEventHandler, createError } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    // 先删除相关的 URL
    execute('DELETE FROM site_urls WHERE environment_id = ?', [id])
    
    // 再删除环境
    execute('DELETE FROM environments WHERE id = ?', [id])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `删除环境失败: ${error.message}`
    })
  }
})

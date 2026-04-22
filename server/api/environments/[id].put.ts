import { defineEventHandler, createError, readBody } from 'h3'
import { execute } from '../../database'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw new Error('缺少 ID')
    
    const body = await readBody(event)
    const { name, color } = body
    
    execute('UPDATE environments SET name = ?, color = ? WHERE id = ?', [name, color, id])
    
    return { success: true }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `更新环境失败: ${error.message}`
    })
  }
})

import { defineEventHandler, createError, readBody } from 'h3'
import { updateSortOrders, isSortableTable } from '#server/db/repositories/sort'
import { requireAuth } from '#server/utils'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)
  try {
    const body = await readBody(event)
    const { table, items } = body

    // 表名来自请求体，必须经过白名单校验
    if (!table || !isSortableTable(table)) {
      throw createError({
        statusCode: 400,
        message: `不支持的表: ${table}`
      })
    }
    if (!Array.isArray(items)) {
      throw createError({
        statusCode: 400,
        message: 'items 必须是数组'
      })
    }

    // 批量更新排序
    await updateSortOrders(table, items, user.userId)

    return { success: true }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: `更新排序失败: ${error.message}`
    })
  }
})

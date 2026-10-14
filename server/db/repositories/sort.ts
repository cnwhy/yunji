import { and, eq } from 'drizzle-orm'
import { getMainDb } from '../client'
import { sites, categories, environments } from '../schema'

/**
 * 批量更新排序（sort-order 接口）
 * 表名来自请求体，必须经过白名单校验，防止 SQL 注入
 */
const SORTABLE_TABLES = {
  sites,
  categories,
  environments
} as const

export type SortableTableName = keyof typeof SORTABLE_TABLES

export function isSortableTable(table: string): table is SortableTableName {
  return table in SORTABLE_TABLES
}

export async function updateSortOrders(
  table: SortableTableName,
  items: { id: string }[],
  userId: string
) {
  const db = await getMainDb()
  const target = SORTABLE_TABLES[table]
  for (const [index, item] of items.entries()) {
    const sortOrder = index * 100
    await db
      .update(target)
      .set({ sort_order: sortOrder })
      .where(and(eq(target.id, item.id), eq(target.user_id, userId)))
  }
}

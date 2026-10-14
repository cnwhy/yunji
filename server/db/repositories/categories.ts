import { and, count, eq } from 'drizzle-orm'
import { getMainDb, type MainDb } from '../client'
import { categories } from '../schema'

async function dbx(db?: MainDb): Promise<MainDb> {
  return db ?? getMainDb()
}

export async function listCategories(userId: string, db?: MainDb) {
  const d = await dbx(db)
  return d
    .select({ id: categories.id, name: categories.name, sort_order: categories.sort_order })
    .from(categories)
    .where(eq(categories.user_id, userId))
    .orderBy(categories.sort_order)
}

export interface CreateCategoryData {
  id: string
  name: string
  sort_order: number
  user_id: string
}

export async function createCategory(data: CreateCategoryData, db?: MainDb) {
  const d = await dbx(db)
  await d.insert(categories).values(data)
}

export async function renameCategory(id: string, userId: string, name: string, db?: MainDb) {
  const d = await dbx(db)
  await d.update(categories).set({ name }).where(and(eq(categories.id, id), eq(categories.user_id, userId)))
}

export async function deleteCategory(id: string, userId: string, db?: MainDb) {
  const d = await dbx(db)
  await d.delete(categories).where(and(eq(categories.id, id), eq(categories.user_id, userId)))
}

export async function countCategories(db?: MainDb): Promise<number> {
  const d = await dbx(db)
  const [row] = await d.select({ count: count() }).from(categories)
  return row?.count || 0
}

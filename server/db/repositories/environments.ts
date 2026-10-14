import { and, count, eq } from 'drizzle-orm'
import { getMainDb, type MainDb } from '../client'
import { environments, siteUrls } from '../schema'

async function dbx(db?: MainDb): Promise<MainDb> {
  return db ?? getMainDb()
}

export async function listEnvironments(userId: string, db?: MainDb) {
  const d = await dbx(db)
  return d
    .select({
      id: environments.id,
      name: environments.name,
      color: environments.color,
      sort_order: environments.sort_order
    })
    .from(environments)
    .where(eq(environments.user_id, userId))
    .orderBy(environments.sort_order)
}

export interface CreateEnvironmentData {
  id: string
  name: string
  color: string
  sort_order: number
  user_id: string
}

export async function createEnvironment(data: CreateEnvironmentData, db?: MainDb) {
  const d = await dbx(db)
  await d.insert(environments).values(data)
}

export async function updateEnvironment(
  id: string,
  userId: string,
  fields: { name: string; color: string },
  db?: MainDb
) {
  const d = await dbx(db)
  await d
    .update(environments)
    .set(fields)
    .where(and(eq(environments.id, id), eq(environments.user_id, userId)))
}

/** 删除环境（先删除该环境下所有 URL，保持与旧行为一致） */
export async function deleteEnvironment(id: string, userId: string, db?: MainDb) {
  const d = await dbx(db)
  await d.delete(siteUrls).where(and(eq(siteUrls.environment_id, id), eq(siteUrls.user_id, userId)))
  await d.delete(environments).where(and(eq(environments.id, id), eq(environments.user_id, userId)))
}

export async function countEnvironments(db?: MainDb): Promise<number> {
  const d = await dbx(db)
  const [row] = await d.select({ count: count() }).from(environments)
  return row?.count || 0
}

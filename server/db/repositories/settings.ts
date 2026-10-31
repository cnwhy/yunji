import { eq, sql } from 'drizzle-orm'
import { getMainDb, runInTransaction } from '../client'
import { systemSettings, userSettings } from '../schema'

/** 读取全局默认设置（key-value） */
export async function getAllSettings(): Promise<Record<string, string>> {
  const db = await getMainDb()
  const rows = await db.select({ key: systemSettings.key, value: systemSettings.value }).from(systemSettings)
  const settings: Record<string, string> = {}
  for (const row of rows) {
    settings[row.key] = row.value
  }
  return settings
}

/** 读取某个空间自己的设置 */
export async function getUserSettings(userId: string): Promise<Record<string, string>> {
  const db = await getMainDb()
  const rows = await db
    .select({ key: userSettings.key, value: userSettings.value })
    .from(userSettings)
    .where(eq(userSettings.user_id, userId))
  const settings: Record<string, string> = {}
  for (const row of rows) {
    settings[row.key] = row.value
  }
  return settings
}

/**
 * 合并后的生效设置：全局默认值 ← 当前空间覆盖
 * userId 为空（尚无可浏览空间）时只返回全局默认值
 */
export async function getEffectiveSettings(userId?: string | null): Promise<Record<string, string>> {
  const globalSettings = await getAllSettings()
  if (!userId) return globalSettings
  const spaceSettings = await getUserSettings(userId)
  return { ...globalSettings, ...spaceSettings }
}

/** 写入某个空间自己的设置（upsert，事务），返回该空间合并后的生效设置 */
export async function upsertUserSettings(userId: string, entries: Record<string, string>): Promise<Record<string, string>> {
  await runInTransaction(async (tx) => {
    for (const [key, value] of Object.entries(entries)) {
      await tx
        .insert(userSettings)
        .values({ user_id: userId, key, value, updated_at: sql`CURRENT_TIMESTAMP` })
        .onConflictDoUpdate({
          target: [userSettings.user_id, userSettings.key],
          set: { value, updated_at: sql`CURRENT_TIMESTAMP` }
        })
    }
  })
  return getEffectiveSettings(userId)
}

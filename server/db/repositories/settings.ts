import { sql } from 'drizzle-orm'
import { getMainDb, runInTransaction, type MainDb } from '../client'
import { systemSettings } from '../schema'

/** 读取全部系统设置（key-value） */
export async function getAllSettings(): Promise<Record<string, string>> {
  const db = await getMainDb()
  const rows = await db.select({ key: systemSettings.key, value: systemSettings.value }).from(systemSettings)
  const settings: Record<string, string> = {}
  for (const row of rows) {
    settings[row.key] = row.value
  }
  return settings
}

/** 批量写入设置（upsert，事务） */
export async function upsertSettings(entries: Record<string, string>): Promise<Record<string, string>> {
  await runInTransaction(async (tx) => {
    for (const [key, value] of Object.entries(entries)) {
      await tx
        .insert(systemSettings)
        .values({ key, value, updated_at: sql`CURRENT_TIMESTAMP` })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updated_at: sql`CURRENT_TIMESTAMP` }
        })
    }
  })
  return getAllSettings()
}

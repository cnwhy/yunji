import { getMainDb, runInTransaction, type MainDb } from '../client'
import { users, categories, environments, sites, siteUrls, systemSettings, userSettings } from '../schema'

/**
 * 备份/恢复（JSON 格式，跨数据库方言通用）
 *
 * SQLite 模式另有 .db 文件整体替换的恢复通道（见 server/utils/db-restore.ts）；
 * JSON 通道用于 Postgres 模式，以及 SQLite → Postgres 的数据迁移。
 */

export const BACKUP_FORMAT = 'yunji-backup'
// v2：新增 user_settings（每个空间自己的外观设置）；v1 备份仍可恢复
export const BACKUP_VERSION = 2

export interface BackupFile {
  format: string
  version: number
  exported_at: string
  data: {
    users: Record<string, unknown>[]
    categories: Record<string, unknown>[]
    environments: Record<string, unknown>[]
    sites: Record<string, unknown>[]
    site_urls: Record<string, unknown>[]
    system_settings: Record<string, unknown>[]
    user_settings?: Record<string, unknown>[]
  }
}

export interface BackupValidation {
  valid: boolean
  error?: string
  userCount?: number
}

/** 导出全量数据为备份结构 */
export async function exportAllData(): Promise<BackupFile> {
  const db = await getMainDb()
  const [userRows, categoryRows, environmentRows, siteRows, siteUrlRows, settingRows, userSettingRows] = await Promise.all([
    db.select().from(users),
    db.select().from(categories),
    db.select().from(environments),
    db.select().from(sites),
    db.select().from(siteUrls),
    db.select().from(systemSettings),
    db.select().from(userSettings)
  ])

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: {
      users: userRows as Record<string, unknown>[],
      categories: categoryRows as Record<string, unknown>[],
      environments: environmentRows as Record<string, unknown>[],
      sites: siteRows as Record<string, unknown>[],
      site_urls: siteUrlRows as Record<string, unknown>[],
      system_settings: settingRows as Record<string, unknown>[],
      user_settings: userSettingRows as Record<string, unknown>[]
    }
  }
}

/** 校验 JSON 备份文件结构 */
export function validateBackupData(parsed: unknown): BackupValidation {
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: '备份文件格式无效（不是 JSON 对象）' }
  }
  const backup = parsed as Partial<BackupFile>
  if (backup.format !== BACKUP_FORMAT) {
    return { valid: false, error: '不是有效的云笈备份文件（format 不匹配）' }
  }
  if (backup.version !== 1 && backup.version !== BACKUP_VERSION) {
    return { valid: false, error: `不支持的备份版本：${backup.version}` }
  }
  const data = backup.data
  if (!data || typeof data !== 'object') {
    return { valid: false, error: '备份文件缺少 data 字段' }
  }
  const requiredTables = ['users', 'categories', 'environments', 'sites', 'site_urls', 'system_settings'] as const
  for (const table of requiredTables) {
    if (!Array.isArray(data[table])) {
      return { valid: false, error: `备份文件缺少 ${table} 数据表` }
    }
  }
  // v1 备份没有 user_settings，恢复后回落到全局默认设置
  if (backup.version >= 2 && !Array.isArray(data.user_settings)) {
    return { valid: false, error: '备份文件缺少 user_settings 数据表' }
  }
  const userCount = data.users!.length
  if (userCount === 0) {
    return { valid: false, error: '备份文件中没有空间数据' }
  }
  for (const user of data.users!) {
    if (!user.id || !user.username || !user.password_hash || !user.role) {
      return { valid: false, error: '备份文件中的空间数据不完整（缺少 id/username/password_hash/role）' }
    }
  }
  return { valid: true, userCount }
}

async function wipeAllTables(db: MainDb) {
  // 先删子表再删父表，满足外键约束
  await db.delete(siteUrls)
  await db.delete(sites)
  await db.delete(categories)
  await db.delete(environments)
  await db.delete(systemSettings)
  await db.delete(userSettings)
  await db.delete(users)
}

async function insertAllTables(db: MainDb, data: BackupFile['data']) {
  // 先插父表再插子表
  if (data.users.length) await db.insert(users).values(data.users as never)
  if (data.categories.length) await db.insert(categories).values(data.categories as never)
  if (data.environments.length) await db.insert(environments).values(data.environments as never)
  if (data.sites.length) await db.insert(sites).values(data.sites as never)
  if (data.site_urls.length) await db.insert(siteUrls).values(data.site_urls as never)
  if (data.system_settings.length) await db.insert(systemSettings).values(data.system_settings as never)
  if (data.user_settings?.length) await db.insert(userSettings).values(data.user_settings as never)
}

/** 将 JSON 备份导入当前数据库（事务内清空并重建全部数据） */
export async function importBackupData(backup: BackupFile): Promise<void> {
  await runInTransaction(async (tx) => {
    await wipeAllTables(tx)
    await insertAllTables(tx, backup.data)
  })
}

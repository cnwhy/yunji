import { and, asc, count, desc, eq, isNull, ne } from 'drizzle-orm'
import { getMainDb, type MainDb } from '../client'
import { users, categories, environments, sites, siteUrls, userSettings } from '../schema'

export type UserRow = typeof users.$inferSelect

async function dbx(db?: MainDb): Promise<MainDb> {
  return db ?? getMainDb()
}

/** 管理员用户列表（不含密码哈希） */
export async function listUsers(db?: MainDb) {
  const d = await dbx(db)
  return d
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      is_disabled: users.is_disabled,
      is_public: users.is_public,
      is_default: users.is_default,
      created_at: users.created_at
    })
    .from(users)
    .orderBy(desc(users.created_at))
}

/** 按用户名查找用户（含密码哈希，登录用） */
export async function getUserByUsername(username: string, db?: MainDb): Promise<UserRow | undefined> {
  const d = await dbx(db)
  const [row] = await d.select().from(users).where(eq(users.username, username))
  return row
}

export async function getUserById(id: string, db?: MainDb): Promise<UserRow | undefined> {
  const d = await dbx(db)
  const [row] = await d.select().from(users).where(eq(users.id, id))
  return row
}

/** 用户名是否已被其他用户占用 */
export async function usernameExists(username: string, excludeId?: string, db?: MainDb): Promise<boolean> {
  const d = await dbx(db)
  const where = excludeId
    ? and(eq(users.username, username), ne(users.id, excludeId))
    : eq(users.username, username)
  const [row] = await d.select({ id: users.id }).from(users).where(where)
  return !!row
}

export async function countUsers(db?: MainDb): Promise<number> {
  const d = await dbx(db)
  const [row] = await d.select({ count: count() }).from(users)
  return row?.count || 0
}

export async function countAdmins(db?: MainDb): Promise<number> {
  const d = await dbx(db)
  const [row] = await d.select({ count: count() }).from(users).where(eq(users.role, 'admin'))
  return row?.count || 0
}

export interface CreateUserData {
  id: string
  username: string
  password_hash: string
  role: string
  is_public?: number
  is_default?: number
}

export async function createUser(data: CreateUserData, db?: MainDb) {
  const d = await dbx(db)
  await d.insert(users).values({
    id: data.id,
    username: data.username,
    password_hash: data.password_hash,
    role: data.role,
    is_disabled: 0,
    is_public: data.is_public ?? 0,
    is_default: data.is_default ?? 0
  })
}

export interface UpdateUserFields {
  username?: string
  role?: string
  is_disabled?: number
  is_public?: number
  is_default?: number
}

export async function updateUserFields(id: string, fields: UpdateUserFields, db?: MainDb) {
  const d = await dbx(db)
  await d.update(users).set(fields).where(eq(users.id, id))
}

export async function updatePasswordHash(id: string, passwordHash: string, db?: MainDb) {
  const d = await dbx(db)
  await d.update(users).set({ password_hash: passwordHash }).where(eq(users.id, id))
}

export async function deleteUser(id: string, db?: MainDb) {
  const d = await dbx(db)
  await d.delete(users).where(eq(users.id, id))
}

/** 取消所有用户的默认标记（设置新默认用户前调用），可排除指定用户 */
export async function clearDefaultUsers(excludeId?: string, db?: MainDb) {
  const d = await dbx(db)
  const query = d.update(users).set({ is_default: 0 })
  if (excludeId) {
    await query.where(ne(users.id, excludeId))
  } else {
    await query
  }
}

/** 最早创建的管理员（引导页恢复后展示用） */
export async function getFirstAdmin(db?: MainDb) {
  const d = await dbx(db)
  const [row] = await d
    .select({ id: users.id, username: users.username, role: users.role })
    .from(users)
    .where(eq(users.role, 'admin'))
    .orderBy(asc(users.created_at))
  return row
}

/**
 * 将旧版本数据（user_id 为 NULL）归到指定管理员名下
 * 用于引导页初始化时继承旧库已有数据
 */
export async function adoptOrphanData(adminId: string, db?: MainDb) {
  const d = await dbx(db)
  await d.update(categories).set({ user_id: adminId }).where(isNull(categories.user_id))
  await d.update(environments).set({ user_id: adminId }).where(isNull(environments.user_id))
  await d.update(sites).set({ user_id: adminId }).where(isNull(sites.user_id))
  await d.update(siteUrls).set({ user_id: adminId }).where(isNull(siteUrls.user_id))
}

// ---------------------------------------------------------------------------
// 公开用户（匿名浏览 / 切换浏览）
// ---------------------------------------------------------------------------

export interface PublicUserBrief {
  id: string
  username: string
  role: string
}

/** 按用户 ID 查找有效公开用户（is_public=1 且未禁用） */
export async function findPublicUserById(id: string, db?: MainDb): Promise<PublicUserBrief | undefined> {
  const d = await dbx(db)
  const [row] = await d
    .select({ id: users.id, username: users.username, role: users.role })
    .from(users)
    .where(and(eq(users.id, id), eq(users.is_public, 1), eq(users.is_disabled, 0)))
    .limit(1)
  return row
}

/** 按用户名查找有效公开用户（/u/<username> 直达） */
export async function findPublicUserByUsername(username: string, db?: MainDb): Promise<PublicUserBrief | undefined> {
  const d = await dbx(db)
  const [row] = await d
    .select({ id: users.id, username: users.username, role: users.role })
    .from(users)
    .where(and(eq(users.username, username), eq(users.is_public, 1), eq(users.is_disabled, 0)))
    .limit(1)
  return row
}

/** 默认公开用户：优先 is_default=1，否则第一个公开用户 */
export async function getDefaultPublicUser(db?: MainDb): Promise<PublicUserBrief | undefined> {
  const d = await dbx(db)
  let [row] = await d
    .select({ id: users.id, username: users.username, role: users.role })
    .from(users)
    .where(and(eq(users.is_public, 1), eq(users.is_default, 1), eq(users.is_disabled, 0)))
    .limit(1)
  if (!row) {
    ;[row] = await d
      .select({ id: users.id, username: users.username, role: users.role })
      .from(users)
      .where(and(eq(users.is_public, 1), eq(users.is_disabled, 0)))
      .orderBy(asc(users.created_at))
      .limit(1)
  }
  return row
}

/** 公开用户列表（登录页公开空间选择），附带各自设置的空间名称 */
export async function listPublicUsers(db?: MainDb) {
  const d = await dbx(db)
  return d
    .select({
      id: users.id,
      username: users.username,
      is_default: users.is_default,
      site_name: userSettings.value
    })
    .from(users)
    .leftJoin(
      userSettings,
      and(eq(userSettings.user_id, users.id), eq(userSettings.key, 'site_name'))
    )
    .where(and(eq(users.is_public, 1), eq(users.is_disabled, 0)))
    .orderBy(desc(users.is_default), asc(users.created_at))
}

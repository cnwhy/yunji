import { and, eq, isNull, max } from 'drizzle-orm'
import { getMainDb, type MainDb } from '../client'
import { sites, siteUrls, categories } from '../schema'

async function dbx(db?: MainDb): Promise<MainDb> {
  return db ?? getMainDb()
}

export interface SiteWithCategoryRow {
  id: string
  name: string
  icon: string | null
  category_id: string | null
  sort_order: number
  remark: string | null
  category_name: string | null
}

/** 当前用户的网站列表（含分类名） */
export async function listSitesWithCategories(userId: string, db?: MainDb): Promise<SiteWithCategoryRow[]> {
  const d = await dbx(db)
  return d
    .select({
      id: sites.id,
      name: sites.name,
      icon: sites.icon,
      category_id: sites.category_id,
      sort_order: sites.sort_order,
      remark: sites.remark,
      category_name: categories.name
    })
    .from(sites)
    .leftJoin(categories, eq(sites.category_id, categories.id))
    .where(eq(sites.user_id, userId))
    .orderBy(sites.sort_order)
}

export interface SiteUrlRow {
  site_id: string
  environment_id: string
  url: string
}

/** 当前用户的所有网站 URL */
export async function listSiteUrls(userId: string, db?: MainDb): Promise<SiteUrlRow[]> {
  const d = await dbx(db)
  return d
    .select({ site_id: siteUrls.site_id, environment_id: siteUrls.environment_id, url: siteUrls.url })
    .from(siteUrls)
    .where(eq(siteUrls.user_id, userId))
}

/** 指定分类（或未分类）下当前用户网站的最大 sort_order */
export async function getMaxSiteSortOrder(
  userId: string,
  categoryId: string | null,
  db?: MainDb
): Promise<number> {
  const d = await dbx(db)
  const where = categoryId
    ? and(eq(sites.category_id, categoryId), eq(sites.user_id, userId))
    : and(isNull(sites.category_id), eq(sites.user_id, userId))
  const [row] = await d.select({ max_order: max(sites.sort_order) }).from(sites).where(where)
  return row?.max_order || 0
}

export async function siteExists(id: string, userId: string, db?: MainDb): Promise<boolean> {
  const d = await dbx(db)
  const [row] = await d.select({ id: sites.id }).from(sites).where(and(eq(sites.id, id), eq(sites.user_id, userId)))
  return !!row
}

export interface CreateSiteData {
  id: string
  name: string
  category_id: string | null
  icon: string
  sort_order: number
  remark: string
  user_id: string
}

export async function createSite(data: CreateSiteData, db?: MainDb) {
  const d = await dbx(db)
  await d.insert(sites).values(data)
}

export interface SiteUrlInput {
  environment_id: string
  url: string
}

/** 为网站插入 URL 记录（ID 由调用方生成） */
export async function insertSiteUrls(
  siteId: string,
  userId: string,
  urls: SiteUrlInput[],
  generateId: () => string,
  db?: MainDb
) {
  const d = await dbx(db)
  if (urls.length === 0) return
  await d.insert(siteUrls).values(
    urls.map((u) => ({
      id: generateId(),
      site_id: siteId,
      environment_id: u.environment_id,
      url: u.url,
      user_id: userId
    }))
  )
}

/** 更新网站基本信息 */
export async function updateSite(
  id: string,
  userId: string,
  fields: {
    name: string
    category_id: string | null
    icon: string
    remark: string
  },
  db?: MainDb
) {
  const d = await dbx(db)
  await d.update(sites).set(fields).where(and(eq(sites.id, id), eq(sites.user_id, userId)))
}

/** 用新的 URL 列表整体替换网站的 URL */
export async function replaceSiteUrls(
  siteId: string,
  userId: string,
  urls: SiteUrlInput[],
  generateId: () => string,
  db?: MainDb
) {
  const d = await dbx(db)
  await d.delete(siteUrls).where(and(eq(siteUrls.site_id, siteId), eq(siteUrls.user_id, userId)))
  await insertSiteUrls(siteId, userId, urls, generateId, d)
}

/** 删除网站（先删除关联 URL） */
export async function deleteSite(id: string, userId: string, db?: MainDb) {
  const d = await dbx(db)
  await d.delete(siteUrls).where(and(eq(siteUrls.site_id, id), eq(siteUrls.user_id, userId)))
  await d.delete(sites).where(and(eq(sites.id, id), eq(sites.user_id, userId)))
}

/** 移动网站到指定分类并设置排序 */
export async function moveSite(
  id: string,
  userId: string,
  fields: { category_id: string | null; sort_order: number },
  db?: MainDb
) {
  const d = await dbx(db)
  await d.update(sites).set(fields).where(and(eq(sites.id, id), eq(sites.user_id, userId)))
}

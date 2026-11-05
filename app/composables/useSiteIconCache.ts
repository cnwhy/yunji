/**
 * 站点图标浏览器本地缓存（IndexedDB）
 *
 * 对未配置图标的站点，自动获取到的图标地址写入 IndexedDB，
 * 后续渲染缓存优先，避免每次进入视口都重复远程分析。
 * 键为规范化站点 URL，值为图标地址（http URL / data URL）+ 保存时间。
 *
 * 数据库打开/升级由 idb-open-plus 管理（无需手动处理 version），
 * 约定式建表：store `icons`，主键 `url`（非自增，需主动提供）。
 * IndexedDB 不可用（隐私模式 / 配额满）时静默降级：读返回 null，写忽略。
 */

import { idbOpen } from 'idb-open-plus'

const DB_NAME = 'site-icon-cache'
const STORE_NAME = 'icons'
// 缓存有效期：7 天
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

interface IconCacheRecord {
  url: string
  icon: string
  savedAt: number
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function openDb(): Promise<IDBDatabase | null> {
  if (!import.meta.client) return null
  try {
    // 约定式：`url` 为主键；incrementalUpdate 默认 true，不会误删未配置的 store
    return await idbOpen(DB_NAME, { store: { [STORE_NAME]: 'url' } })
  } catch {
    console.warn('[Icon Cache] IndexedDB 打开失败，图标缓存不可用')
    return null
  }
}

/** 规范化缓存键：统一协议 / 小写主机 / 去默认端口与查询参数 / 根路径去尾部斜杠 */
function normalizeCacheKey(rawUrl: string): string {
  const value = rawUrl.trim()
  if (!value) return value
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    url.hash = ''
    url.search = ''
    if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
      url.port = ''
    }
    const path = url.pathname
    return `${url.protocol}//${url.host.toLowerCase()}${path === '/' ? '' : path}`
  } catch {
    return value.toLowerCase()
  }
}

/** 读取缓存图标；无记录 / 已过期 / IndexedDB 不可用时返回 null */
export async function getCachedIcon(rawUrl: string): Promise<string | null> {
  const db = await openDb()
  if (!db) return null
  const url = normalizeCacheKey(rawUrl)
  if (!url) return null
  try {
    const record = await reqToPromise<IconCacheRecord | undefined>(
      db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(url) as IDBRequest<IconCacheRecord | undefined>
    )
    if (!record) return null
    if (Date.now() - record.savedAt > CACHE_TTL_MS) {
      await deleteCachedIcon(url)
      return null
    }
    return record.icon
  } catch {
    return null
  }
}

/** 写入缓存图标（IndexedDB 不可用时静默忽略） */
export async function setCachedIcon(rawUrl: string, icon: string): Promise<void> {
  if (!icon) return
  const db = await openDb()
  if (!db) return
  const url = normalizeCacheKey(rawUrl)
  if (!url) return
  try {
    await reqToPromise(
      db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put({ url, icon, savedAt: Date.now() } as IconCacheRecord)
    )
  } catch {
    // 配额满等写入失败：静默降级，不影响现有逻辑
  }
}

/** 删除缓存记录（用于图标失效后重新分析） */
export async function deleteCachedIcon(rawUrl: string): Promise<void> {
  const db = await openDb()
  if (!db) return
  const url = normalizeCacheKey(rawUrl)
  if (!url) return
  try {
    await reqToPromise(db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(url))
  } catch {
    // 忽略删除失败
  }
}

export const useSiteIconCache = () => ({
  getCachedIcon,
  setCachedIcon,
  deleteCachedIcon
})

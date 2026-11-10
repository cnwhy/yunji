/**
 * 站点图标缓存优先分析与批量检测
 *
 * - analyzeIconWithCache：单 URL 缓存优先（命中且图片可加载直接返回，否则分析并回写 IndexedDB），
 *   SiteIcon 与批量检测共用，避免逻辑重复。
 * - runBatchIconDetection：批量分析未配置图标的站点（只检测，不写数据库），返回逐项结果。
 * - saveDetectedIcons：把用户确认的图标地址批量写入数据库（sites.icon，复用 PUT /api/sites/:id）。
 */
import { useIconAnalyzer } from '~/composables/useIconAnalyzer'
import { useSiteIconCache } from '~/composables/useSiteIconCache'
import { DataService } from '~/services/dataService'
import type { Site } from '~/types/database'

const IMAGE_TIMEOUT_MS = 6000

/** 图片可加载探测（与 SiteIcon 行为一致；data URL 直接视为可用） */
function probeImage(url: string): Promise<boolean> {
  if (url.startsWith('data:')) return Promise.resolve(true)
  return new Promise((resolve) => {
    const img = new Image()
    // 不发送 Referer，绕开目标站点对图片直链的防盗链校验
    img.referrerPolicy = 'no-referrer'
    const timer = window.setTimeout(() => {
      img.src = ''
      resolve(false)
    }, IMAGE_TIMEOUT_MS)
    img.onload = () => {
      window.clearTimeout(timer)
      resolve(true)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      resolve(false)
    }
    img.src = url
  })
}

/** 单 URL 缓存优先的图标获取：命中且可用直接返回；否则分析并回写缓存 */
export async function analyzeIconWithCache(url: string): Promise<string | null> {
  const { getCachedIcon, setCachedIcon, deleteCachedIcon } = useSiteIconCache()
  const { analyzeIcon } = useIconAnalyzer()

  const cached = await getCachedIcon(url)
  if (cached) {
    if (await probeImage(cached)) return cached
    await deleteCachedIcon(url)
  }
  const icon = await analyzeIcon(url)
  if (icon) {
    await setCachedIcon(url, icon)
  }
  return icon
}

export interface IconTaskResult {
  siteId: string
  siteName: string
  url: string
  status: 'success' | 'failed' | 'skipped'
  icon?: string | null
  /** 失败原因；'no_icon' 表示未找到图标，'stopped' 表示被用户停止，其余为原始错误消息 */
  error?: string | null
}

/**
 * 批量检测图标（只分析，不保存）
 * @param tasks 站点（须含完整字段）+ 目标 URL 列表
 * @param concurrency 并发数上限
 * @param onProgress 每项完成后回调
 * @param shouldStop 返回 true 时不再领取新任务
 * @param stopSignal 停止信号：resolve 时正在进行的请求立即短路（不等网络超时），当前项标记为 skipped
 */
export async function runBatchIconDetection(
  tasks: Array<{ site: Site; url: string }>,
  concurrency: number,
  onProgress: (result: IconTaskResult) => void,
  shouldStop: () => boolean,
  stopSignal?: Promise<void>
): Promise<IconTaskResult[]> {
  const results: IconTaskResult[] = []
  let index = 0

  const worker = async () => {
    while (index < tasks.length && !shouldStop()) {
      const task = tasks[index]!
      index++
      const result: IconTaskResult = {
        siteId: task.site.id,
        siteName: task.site.name,
        url: task.url,
        status: 'failed',
        error: undefined
      }
      try {
        const icon = stopSignal
          ? await Promise.race([
              analyzeIconWithCache(task.url),
              stopSignal.then(() => null as string | null)
            ])
          : await analyzeIconWithCache(task.url)
        if (icon) {
          result.status = 'success'
          result.icon = icon
        } else if (shouldStop()) {
          result.status = 'skipped'
          result.error = 'stopped'
        } else {
          result.error = 'no_icon'
        }
      } catch (error: any) {
        result.error = error?.message || String(error)
      }
      results.push(result)
      onProgress(result)
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker())
  await Promise.all(workers)
  return results
}

export interface IconSaveResult {
  siteId: string
  siteName: string
  status: 'success' | 'failed' | 'skipped'
  error?: string | null
}

/**
 * 批量保存图标地址到数据库（sites.icon）
 * @param items 已确认保存的站点 + 图标
 * @param concurrency 并发数上限
 * @param onProgress 每项完成后回调
 * @param shouldStop 返回 true 时不再领取新任务
 * @param asDataUrl 为 true 时先把 http 图标转为 data URL 再保存（转换失败降级存原值）
 * @param stopSignal 停止信号：resolve 时正在进行的转换/保存立即短路（不等网络超时），当前项标记为 skipped
 */
export async function saveDetectedIcons(
  items: Array<{ site: Site; icon: string }>,
  concurrency: number,
  onProgress: (result: IconSaveResult) => void,
  shouldStop: () => boolean,
  asDataUrl = false,
  stopSignal?: Promise<void>
): Promise<IconSaveResult[]> {
  const results: IconSaveResult[] = []
  let index = 0

  const worker = async () => {
    while (index < items.length && !shouldStop()) {
      const item = items[index]!
      index++
      const result: IconSaveResult = {
        siteId: item.site.id,
        siteName: item.site.name,
        status: 'failed',
        error: undefined
      }
      try {
        // 勾选"转为 data URL"时，http 图标先转内联再保存；转换失败保留原值继续保存
        let icon = item.icon
        if (asDataUrl && !icon.startsWith('data:')) {
          const converted = stopSignal
            ? await Promise.race([
                useIconAnalyzer().convertIconToDataUrl(icon),
                stopSignal.then(() => null as string | null)
              ])
            : await useIconAnalyzer().convertIconToDataUrl(icon)
          if (converted) icon = converted
        }
        if (shouldStop()) {
          result.status = 'skipped'
          result.error = 'stopped'
        } else {
          const dataService = new DataService()
          const saved = stopSignal
            ? await Promise.race([
                dataService.saveSite(
                  item.site.id,
                  {
                    name: item.site.name,
                    categoryId: item.site.category_id,
                    icon,
                    remark: item.site.remark
                  },
                  item.site.site_urls ?? []
                ),
                stopSignal.then(() => null as string | null)
              ])
            : await dataService.saveSite(
                item.site.id,
                {
                  name: item.site.name,
                  categoryId: item.site.category_id,
                  icon,
                  remark: item.site.remark
                },
                item.site.site_urls ?? []
              )
          if (saved === null && shouldStop()) {
            result.status = 'skipped'
            result.error = 'stopped'
          } else {
            result.status = 'success'
          }
        }
      } catch (error: any) {
        result.error = error?.message || String(error)
      }
      results.push(result)
      onProgress(result)
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}

import { reactive } from 'vue'
import { isLatencyEnabled } from './useLatencySettings'

export interface LatencyResult {
  url: string
  latency: number | null
  error: string | null
  measuredAt: number
}

/** 结果缓存时长：5 分钟内同一 URL 不再自动检测 */
const CACHE_TTL = 5 * 60 * 1000
/** 单次请求超时 */
const TIMEOUT_MS = 5000
/** 全局同时进行的检测数上限 */
const MAX_CONCURRENCY = 5
/** 每个 URL 连续采样次数，取最小值以降低网络抖动影响 */
const SAMPLE_COUNT = 1

const results = reactive(new Map<string, LatencyResult>())
const pending = reactive(new Set<string>())
const inflight = new Map<string, {
  promise: Promise<LatencyResult | null>
  checks: Array<() => boolean>
}>()

let activeCount = 0
const waiters: Array<() => void> = []

function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENCY) {
    activeCount++
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    waiters.push(() => {
      activeCount++
      resolve()
    })
  })
}

function releaseSlot() {
  activeCount--
  waiters.shift()?.()
}

/**
 * 请求一次并在拿到响应头后立即中断，只计首字节往返，不下载内容。
 * GET 比 HEAD 的站点兼容性更好（不少站点/WAF 会拒绝 HEAD）。
 */
async function measureOnce(url: string): Promise<number> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
  const start = performance.now()

  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
      // redirect: 'manual',  // 和 no-cors 互斥
    })
    return Math.round(performance.now() - start)
  }catch(e : any){
    console.log('no-cors error', e, e?.message)
    throw e
  } finally {
    console.log('no-cors finally')
    window.clearTimeout(timeoutId)
    controller.abort()
  }
}

async function measure(url: string): Promise<LatencyResult> {
  let latency: number | null = null
  let error: string | null = null

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    try {
      const value = await measureOnce(url)
      if (latency === null || value < latency) latency = value
    } catch (e: any) {
      error = e?.name === 'AbortError' ? 'Timeout' : e?.message || 'Ping failed'
    }
  }

  if (latency !== null) error = null
  return { url, latency, error, measuredAt: Date.now() }
}

export const useLatencyProbe = () => {
  /** 读取某个 URL 的缓存结果（响应式） */
  const getResult = (url: string): LatencyResult | null => results.get(url) ?? null

  /** 缓存是否仍然新鲜 */
  const isFresh = (url: string): boolean => {
    const result = results.get(url)
    return !!result && Date.now() - result.measuredAt < CACHE_TTL
  }

  /** 该 URL 是否正在检测 */
  const isPending = (url: string): boolean => pending.has(url)

  /**
   * 触发检测：默认复用新鲜缓存与进行中的请求，force 时强制重新检测。
   * 同一 URL 全页面共享结果，不会因多张卡片重复发起。
   */
  const probe = (url: string, options: { force?: boolean; shouldRun?: () => boolean } = {}): Promise<LatencyResult | null> => {
    if (!import.meta.client || !isLatencyEnabled()) return Promise.resolve(null)
    const shouldRun = options.shouldRun ?? (() => true)
    if (!shouldRun()) return Promise.resolve(null)

    if (!options.force && isFresh(url)) {
      return Promise.resolve(results.get(url)!)
    }

    const running = inflight.get(url)
    if (running) {
      running.checks.push(shouldRun)
      return running.promise
    }

    const checks = [shouldRun]
    pending.add(url)
    const promise = (async () => {
      await acquireSlot()
      try {
        // 排队期间卡片可能离屏、页面隐藏或开关关闭；手动请求可独立保留。
        if (!isLatencyEnabled() || !checks.some(check => check())) return null
        const result = await measure(url)
        results.set(url, result)
        return result
      } finally {
        releaseSlot()
        pending.delete(url)
        inflight.delete(url)
      }
    })()

    inflight.set(url, { promise, checks })
    return promise
  }

  return { getResult, isFresh, isPending, probe }
}

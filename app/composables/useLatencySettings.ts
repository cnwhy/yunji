// 延迟检测配置：autoDetect 为本机总开关（兼管自动检测/实时刷新/间隔），全部只存浏览器 localStorage，不随空间同步。

import { computed, ref } from 'vue'

export const MIN_PING_INTERVAL = 10
export const MAX_PING_INTERVAL = 3600

interface LatencyPrefs {
  autoDetect: boolean
  autoRefresh: boolean
  refreshInterval: number
}

const DEFAULT_PREFS: LatencyPrefs = { autoDetect: true, autoRefresh: false, refreshInterval: 60 }
const PREFS_KEY = 'latency-prefs'

// 模块级单例：全应用共享同一份配置状态
const prefs = ref<LatencyPrefs>({ ...DEFAULT_PREFS })
let loaded = false

export function isValidPingInterval(value: unknown): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false
  const text = String(value)
  if (!/^\d+$/.test(text)) return false
  const seconds = Number(text)
  return Number.isInteger(seconds) && seconds >= MIN_PING_INTERVAL && seconds <= MAX_PING_INTERVAL
}

function parsePrefs(raw: string): LatencyPrefs {
  try {
    const data = JSON.parse(raw) as Partial<LatencyPrefs>
    return {
      autoDetect: typeof data.autoDetect === 'boolean' ? data.autoDetect : DEFAULT_PREFS.autoDetect,
      autoRefresh: typeof data.autoRefresh === 'boolean' ? data.autoRefresh : DEFAULT_PREFS.autoRefresh,
      refreshInterval: isValidPingInterval(data.refreshInterval)
        ? Number(data.refreshInterval)
        : DEFAULT_PREFS.refreshInterval
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

function ensureLoaded() {
  if (loaded) return
  loaded = true
  if (!import.meta.client) return
  try {
    const rawPrefs = localStorage.getItem(PREFS_KEY)
    if (rawPrefs) {
      prefs.value = parsePrefs(rawPrefs)
    }
  } catch {
    // 读取失败时保持默认
  }
}

function persistPrefs() {
  if (!import.meta.client) return
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs.value))
  } catch {
    console.warn('[LatencySettings] localStorage 写入失败')
  }
}

export const useLatencySettings = () => {
  ensureLoaded()

  const autoDetect = computed(() => prefs.value.autoDetect)
  const autoRefresh = computed(() => prefs.value.autoRefresh)
  const refreshInterval = computed(() => prefs.value.refreshInterval)

  const setAutoDetect = (value: boolean) => {
    prefs.value = { ...prefs.value, autoDetect: value }
    persistPrefs()
  }

  const setAutoRefresh = (value: boolean) => {
    prefs.value = { ...prefs.value, autoRefresh: value }
    persistPrefs()
  }

  const setRefreshInterval = (value: number) => {
    prefs.value = { ...prefs.value, refreshInterval: value }
    persistPrefs()
  }

  return {
    autoDetect, autoRefresh, refreshInterval,
    setAutoDetect, setAutoRefresh, setRefreshInterval
  }
}

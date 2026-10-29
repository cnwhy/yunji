/**
 * 站点图标获取来源偏好
 *
 * 仅存浏览器本地（localStorage），不落服务端、不随账号同步。
 * - 'server'：优先服务端抓取（默认，行为与历史版本一致）
 * - 'browser'：优先浏览器端抓取（可借浏览器插件放开跨域，绕过 Workers / 内网 / 自签证书限制）
 *
 * 无论选哪种作为优先，失败都会自动降级到另一种。
 */

import { computed, ref } from 'vue'

export type IconSource = 'server' | 'browser'

const STORAGE_KEY = 'icon-source-preference'
const DEFAULT_SOURCE: IconSource = 'server'

// 模块级单例：全应用共享同一份偏好
const preferredSource = ref<IconSource>(DEFAULT_SOURCE)
let loaded = false

function readFromStorage() {
  if (!import.meta.client) return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'server' || raw === 'browser') {
      preferredSource.value = raw
      return
    }
    // 兼容 JSON 结构 {"source":"browser"}
    if (raw) {
      const parsed = JSON.parse(raw) as { source?: string } | null
      if (parsed?.source === 'server' || parsed?.source === 'browser') {
        preferredSource.value = parsed.source
      }
    }
  } catch {
    // 解析失败保留默认值
  }
}

function ensureLoaded() {
  if (loaded || !import.meta.client) return
  loaded = true
  readFromStorage()
}

/**
 * 写入偏好（同时立即持久化到 localStorage）
 */
export function setPreferredIconSource(source: IconSource) {
  preferredSource.value = source
  if (import.meta.client) {
    try {
      localStorage.setItem(STORAGE_KEY, source)
    } catch {
      console.warn('[IconSource] localStorage 写入失败')
    }
  }
}

/**
 * 供非组件环境（如 composable 内部逻辑）同步读取当前偏好
 */
export function getPreferredIconSource(): IconSource {
  ensureLoaded()
  return preferredSource.value
}

export function useIconSourceSettings() {
  ensureLoaded()

  const preferBrowser = computed(() => preferredSource.value === 'browser')

  function togglePreferBrowser(value?: boolean) {
    const next = value === undefined ? !preferBrowser.value : value
    setPreferredIconSource(next ? 'browser' : 'server')
  }

  return {
    preferredSource,
    preferBrowser,
    setPreferredIconSource,
    togglePreferBrowser
  }
}

/**
 * 站点图标获取来源偏好
 *
 * 仅存浏览器本地（localStorage），不落服务端、不随账号同步。
 * 默认值按部署环境区分（见 runtimeConfig.public.iconSourceDefault）：
 * - Cloudflare Workers 构建：'browser'（优先浏览器端抓取，服务端在 Workers 上受限）
 * - 本地 / Docker 构建：'server'（行为与历史版本一致）
 * 用户手动切换后写入 localStorage，之后以本地记录为准。
 *
 * - 'server'：优先服务端抓取
 * - 'browser'：优先浏览器端抓取（可借浏览器插件放开跨域，绕过 Workers / 内网 / 自签证书限制）
 *
 * 无论选哪种作为优先，失败都会自动降级到另一种。
 */

import { computed, ref } from 'vue'

export type IconSource = 'server' | 'browser'

const STORAGE_KEY = 'icon-source-preference'
// 兜底默认值：本地 / Docker 部署保持服务端优先（与历史行为一致）
const FALLBACK_SOURCE: IconSource = 'server'

/**
 * 解析部署环境给出的默认来源
 * - Cloudflare Workers 构建：runtimeConfig.public.iconSourceDefault = 'browser'
 * - 本地 / Docker 构建：'server'
 * 未在本地手动切换过（localStorage 无记录）时以该值为准
 */
export function getDefaultIconSource(): IconSource {
  try {
    const configured = useRuntimeConfig().public.iconSourceDefault
    if (configured === 'browser' || configured === 'server') return configured
  } catch {
    // 无 Nuxt 上下文（单测 / 模块初始化早期）时回退
  }
  return FALLBACK_SOURCE
}

// 模块级单例：全应用共享同一份偏好
const preferredSource = ref<IconSource>(FALLBACK_SOURCE)
let loaded = false

/**
 * 读取本地已保存的偏好
 * @returns 是否读到有效值
 */
function readFromStorage(): boolean {
  if (!import.meta.client) return false
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'server' || raw === 'browser') {
      preferredSource.value = raw
      return true
    }
    // 兼容 JSON 结构 {"source":"browser"}
    if (raw) {
      const parsed = JSON.parse(raw) as { source?: string } | null
      if (parsed?.source === 'server' || parsed?.source === 'browser') {
        preferredSource.value = parsed.source
        return true
      }
    }
  } catch {
    // 解析失败视为未设置
  }
  return false
}

function ensureLoaded() {
  if (loaded) return
  loaded = true
  if (!import.meta.client) {
    // SSR 阶段按部署环境默认值渲染，避免首屏与服务端默认不一致
    preferredSource.value = getDefaultIconSource()
    return
  }
  if (!readFromStorage()) {
    preferredSource.value = getDefaultIconSource()
  }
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
  // 当前部署环境的默认来源（Workers 为 browser，本地 / Docker 为 server）
  const defaultSource = getDefaultIconSource()

  function togglePreferBrowser(value?: boolean) {
    const next = value === undefined ? !preferBrowser.value : value
    setPreferredIconSource(next ? 'browser' : 'server')
  }

  return {
    preferredSource,
    preferBrowser,
    defaultSource,
    setPreferredIconSource,
    togglePreferBrowser
  }
}

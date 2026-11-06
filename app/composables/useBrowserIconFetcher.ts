/**
 * 浏览器端站点图标抓取
 *
 * 复用 shared/utils/icon-extract.ts 的解析规则（与服务端完全一致），
 * 直接在当前页面上下文里 fetch 目标站点 HTML 并解析 <link rel="icon">，
 * 从而绕过 Workers / 服务端因为无 undici、CF 出口被拦、自签证书、内网地址
 * 等限制导致的抓取失败。
 *
 * 注意：浏览器受同源策略约束，跨域抓取需要目标站点返回 CORS 头
 * （通常通过浏览器插件的 DNR 注入 Access-Control-Allow-Origin 实现）。
 * 任一步失败都返回 null，由调用方降级到服务端链路。
 */

// 用 Nuxt 的 #shared 别名引用，避免 SSR 打包时按相对路径解析到 .nuxt/dist 下而找不到源文件
import { extractIcon } from '#shared/utils/icon-extract'

const HTML_TIMEOUT_MS = 8000
const IMAGE_TIMEOUT_MS = 6000
const MAX_REDIRECT_DEPTH = 3
const MAX_ICON_BYTES = 1024 * 1024 // 1MB，超过则放弃浏览器端转换
// 该站点不返回 CORS 头：能成功 fetch 说明浏览器侧已放开跨域
const CORS_PROBE_URL = 'https://example.com/'
const CORS_PROBE_TIMEOUT_MS = 4000

function withTimeout(ms: number): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), ms)
  return { signal: controller.signal, done: () => window.clearTimeout(timer) }
}

/** 规范化用户输入的站点地址（允许省略协议） */
function normalizeUrl(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const parsed = new URL(withProtocol)
    if (!['http:', 'https:'].includes(parsed.protocol)) return null
    return parsed.toString()
  } catch {
    return null
  }
}

/** 读取页面 HTML（跟随 HTTP 重定向） */
async function fetchHtmlInBrowser(url: string): Promise<{ html: string; finalUrl: URL } | null> {
  const { signal, done } = withTimeout(HTML_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      signal,
      headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
    })
    // 部分站点 favicon 页面返回 403/404，仍尝试解析已有内容
    const html = await response.text()
    const finalUrl = new URL(response.url || url)
    return { html, finalUrl }
  } catch {
    return null
  } finally {
    done()
  }
}

/** 用 <img> 探活图标地址（图片展示不受 CORS 限制） */
function probeIconInBrowser(iconUrl: string): Promise<boolean> {
  if (iconUrl.startsWith('data:')) return Promise.resolve(true)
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
    img.src = iconUrl
  })
}

/** 递归解析（处理 meta refresh 页面级跳转） */
async function analyzeRecursive(url: string, depth: number): Promise<string | null> {
  if (depth > MAX_REDIRECT_DEPTH) return null

  const page = await fetchHtmlInBrowser(url)
  if (!page) return null

  const result = extractIcon(page.html, page.finalUrl)

  if (result.redirectUrl) {
    return await analyzeRecursive(result.redirectUrl, depth + 1)
  }

  if (result.icon) {
    if (await probeIconInBrowser(result.icon)) {
      return result.icon
    }
    // 解析到的图标不可用，退回站点默认 favicon.ico
    const fallback = `${page.finalUrl.origin}/favicon.ico`
    if (await probeIconInBrowser(fallback)) {
      return fallback
    }
    return null
  }

  return null
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => {
      const { t } = useI18n()
      reject(new Error(t('errors.readIconFailed')))
    }
    reader.readAsDataURL(blob)
  })
}

/** 用 canvas 兜底转换（需图标响应带 CORS 头，否则画布会被污染） */
function convertViaCanvas(iconUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    // 不发送 Referer，绕开目标站点对图片直链的防盗链校验
    img.referrerPolicy = 'no-referrer'
    const timer = window.setTimeout(() => resolve(null), IMAGE_TIMEOUT_MS)
    img.onload = () => {
      window.clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || 32
        canvas.height = img.naturalHeight || 32
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      resolve(null)
    }
    img.src = iconUrl
  })
}

export const useBrowserIconFetcher = () => {
  const { t } = useI18n()
  /**
   * 检测浏览器侧是否已允许跨域（例如已安装放开跨域的插件）
   */
  const checkCrossOriginAllowed = async (): Promise<boolean> => {
    if (!import.meta.client) return false
    const { signal, done } = withTimeout(CORS_PROBE_TIMEOUT_MS)
    try {
      await fetch(CORS_PROBE_URL, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal
      })
      return true
    } catch {
      return false
    } finally {
      done()
    }
  }

  /**
   * 浏览器端分析站点图标，返回图标 URL（失败返回 null）
   */
  const analyzeIconInBrowser = async (rawUrl: string): Promise<string | null> => {
    if (!import.meta.client) return null
    const normalized = normalizeUrl(rawUrl)
    if (!normalized) return null
    try {
      return await analyzeRecursive(normalized, 0)
    } catch {
      return null
    }
  }

  /**
   * 浏览器端把图标 URL 转成 data URL（失败返回 null）
   */
  const convertIconToDataUrlInBrowser = async (rawIconUrl: string): Promise<string | null> => {
    if (!import.meta.client) return null
    const iconUrl = rawIconUrl.trim()
    if (!iconUrl) return null
    // 已经是 data URL，直接返回
    if (iconUrl.startsWith('data:')) return iconUrl

    const { signal, done } = withTimeout(HTML_TIMEOUT_MS)
    try {
      const response = await fetch(iconUrl, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        signal,
        // 不发送 Referer，绕开目标站点对图片直链的防盗链校验
        referrerPolicy: 'no-referrer',
        headers: { Accept: 'image/*,*/*;q=0.8' }
      })
      if (!response.ok) throw new Error(t('errors.fetchIconFailed', { status: response.status }))

      const contentType = response.headers.get('content-type') || 'image/png'
      if (!contentType.startsWith('image/')) {
        throw new Error(t('errors.notImage', { type: contentType }))
      }

      const blob = await response.blob()
      if (blob.size > MAX_ICON_BYTES) {
        throw new Error(t('errors.iconTooLarge', { size: (blob.size / 1024).toFixed(0) }))
      }
      const dataUrl = await blobToDataUrl(blob)
      return dataUrl || null
    } catch {
      // fetch 被 CORS 拦下时尝试 canvas（同样依赖 CORS，但覆盖部分图片直链场景）
      return await convertViaCanvas(iconUrl)
    } finally {
      done()
    }
  }

  return {
    checkCrossOriginAllowed,
    analyzeIconInBrowser,
    convertIconToDataUrlInBrowser
  }
}

import { useBrowserIconFetcher } from '~/composables/useBrowserIconFetcher'
import { getPreferredIconSource } from '~/composables/useIconSourceSettings'

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: number
}

interface SharedSocket {
  socket: WebSocket
  pending: Map<string, PendingRequest>
  queue: string[]
  idleTimer: number | undefined
}

// 页面级共享连接：同一接口路径的所有请求复用同一条 WebSocket，通过 requestId 多路复用
const sharedSockets = new Map<string, SharedSocket>()

const REQUEST_TIMEOUT_MS = 15000
const IDLE_CLOSE_MS = 30000

function armIdleClose(entry: SharedSocket) {
  if (entry.idleTimer !== undefined) window.clearTimeout(entry.idleTimer)
  entry.idleTimer = window.setTimeout(() => {
    entry.idleTimer = undefined
    if (entry.pending.size === 0 && entry.socket.readyState === WebSocket.OPEN) {
      entry.socket.close()
    }
  }, IDLE_CLOSE_MS)
}

function settleRequest(entry: SharedSocket, requestId: string, error?: Error, result?: unknown) {
  const request = entry.pending.get(requestId)
  if (!request) return
  entry.pending.delete(requestId)
  window.clearTimeout(request.timer)
  if (error) request.reject(error)
  else request.resolve(result)
  armIdleClose(entry)
}

function getSharedSocket(path: string): SharedSocket {
  const existing = sharedSockets.get(path)
  if (existing && existing.socket.readyState < WebSocket.CLOSING) {
    return existing
  }

  const endpoint = new URL(path, window.location.origin)
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(endpoint)
  const entry: SharedSocket = { socket, pending: new Map(), queue: [], idleTimer: undefined }
  sharedSockets.set(path, entry)

  socket.addEventListener('open', () => {
    const queued = entry.queue
    entry.queue = []
    for (const message of queued) socket.send(message)
  })

  socket.addEventListener('message', (event) => {
    let response: { requestId?: unknown; ok?: unknown; error?: unknown }
    try {
      response = JSON.parse(event.data)
    } catch {
      return
    }
    if (typeof response.requestId !== 'string') return
    const { t } = useI18n()
    const error =
      response.ok === true
        ? undefined
        : new Error(typeof response.error === 'string' && response.error ? response.error : t('errors.requestFailed'))
    settleRequest(entry, response.requestId, error, response)
  })

  socket.addEventListener('close', () => {
    if (entry.idleTimer !== undefined) {
      window.clearTimeout(entry.idleTimer)
      entry.idleTimer = undefined
    }
    entry.queue = []
    const { t } = useI18n()
    for (const request of entry.pending.values()) {
      window.clearTimeout(request.timer)
      request.reject(new Error(t('errors.wsClosed')))
    }
    entry.pending.clear()
    // 仅当映射仍指向当前连接时才移除，避免误删重建后的新连接
    if (sharedSockets.get(path) === entry) {
      sharedSockets.delete(path)
    }
  })

  return entry
}

function requestViaWebSocket<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const entry = getSharedSocket(path)
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`

    const timer = window.setTimeout(() => {
      entry.pending.delete(requestId)
      const { t } = useI18n()
      reject(new Error(t('errors.wsTimeout')))
      armIdleClose(entry)
    }, REQUEST_TIMEOUT_MS)

    entry.pending.set(requestId, {
      resolve: resolve as (value: unknown) => void,
      reject,
      timer
    })

    const message = JSON.stringify({ requestId, ...payload })
    if (entry.socket.readyState === WebSocket.OPEN) {
      entry.socket.send(message)
    } else {
      // CONNECTING 期间先入队，连接建立后统一发送
      entry.queue.push(message)
    }

    armIdleClose(entry)
  })
}

/**
 * 自动分析网站图标
 */
export const useIconAnalyzer = () => {
  const { iconifyApiUrl } = useIconifyApi()
  const { t } = useI18n()
  const { analyzeIconInBrowser, convertIconToDataUrlInBrowser } = useBrowserIconFetcher()
  /**
   * 判断是否是 Iconify 图标名称格式
   * 格式: prefix:name 或 prefix:name:color (颜色可以是 #RRGGBB 或 RRGGBB)
   */
  function isIconifyIcon(iconName: string): boolean {
    // 支持两种颜色格式：带 # 和不带 #
    return /^[a-z0-9-]+:[a-z0-9-]+(:#?[a-fA-F0-9]{6})?$/.test(iconName)
  }

  function convertIconViaWebSocket(url: string): Promise<{ dataUrl: string; size: number; contentType: string }> {
    return requestViaWebSocket('/api/icon-to-dataurl/ws', { url })
  }

  function analyzeIconViaWebSocket(url: string): Promise<{ icon: string | null }> {
    return requestViaWebSocket('/api/icon-analyzer/ws', { url })
  }

  /**
   * 服务端分析图标（WebSocket 优先，失败降级 $fetch）
   */
  const analyzeIconViaServer = async (url: string): Promise<string | null> => {
    let result: { icon: string | null }
    try {
      result = await analyzeIconViaWebSocket(url)
    } catch {
      result = await $fetch<{ icon: string | null }>('/api/icon-analyzer', {
        method: 'POST',
        body: { url }
      })
    }
    return result.icon
  }

  /**
   * 分析 URL 并获取图标地址
   * 按用户偏好决定优先使用浏览器端还是服务端，优先方失败时自动降级到另一方
   * @param url 网站 URL
   * @returns 图标地址，如果全部失败返回 null
   */
  const analyzeIcon = async (url: string): Promise<string | null> => {
    const preferBrowser = getPreferredIconSource() === 'browser'
    const sources: Array<'browser' | 'server'> = preferBrowser ? ['browser', 'server'] : ['server', 'browser']

    for (const source of sources) {
      try {
        if (source === 'browser') {
          if (!import.meta.client) continue
          const icon = await analyzeIconInBrowser(url)
          if (icon) {
            console.log('[Icon Analyzer] 浏览器端获取成功:', icon)
            return icon
          }
          console.warn('[Icon Analyzer] 浏览器端未获取到图标，尝试降级')
          continue
        }

        const icon = await analyzeIconViaServer(url)
        if (icon) {
          return icon
        }
        console.warn('[Icon Analyzer] 服务端未获取到图标，尝试降级')
      } catch (error) {
        console.error(`[Icon Analyzer] ${source === 'browser' ? '浏览器端' : '服务端'}分析图标失败:`, error)
      }
    }

    return null
  }

  /**
   * 服务端将图标 URL 转换为 data URL（WebSocket 优先，失败降级 $fetch）
   */
  const convertIconViaServer = async (iconUrl: string): Promise<string | null> => {
    let result: { dataUrl: string; size: number; contentType: string }
    try {
      result = await convertIconViaWebSocket(iconUrl)
    } catch {
      result = await $fetch<{ dataUrl: string; size: number; contentType: string }>('/api/icon-to-dataurl', {
        method: 'POST',
        body: { url: iconUrl }
      })
    }

    console.log(`[Icon Converter] 转换成功，大小: ${(result.size / 1024).toFixed(2)} KB`)
    return result.dataUrl
  }

  /**
   * 将图标 URL 转换为 data URL
   * - Iconify 图标名称：在前端通过 Iconify API 获取 SVG 并转换
   * - 普通图片 URL：按用户偏好决定优先浏览器端还是服务端，失败自动降级
   * @param iconUrl 图标 URL 或 Iconify 名称
   * @returns data URL，如果失败返回 null
   */
  const convertIconToDataUrl = async (iconUrl: string): Promise<string | null> => {
    // 如果是 Iconify 图标名称，在前端转换
    if (isIconifyIcon(iconUrl)) {
      return await convertIconifyToDataUrl(iconUrl)
    }

    const preferBrowser = getPreferredIconSource() === 'browser'
    const sources: Array<'browser' | 'server'> = preferBrowser ? ['browser', 'server'] : ['server', 'browser']

    for (const source of sources) {
      try {
        if (source === 'browser') {
          if (!import.meta.client) continue
          const dataUrl = await convertIconToDataUrlInBrowser(iconUrl)
          if (dataUrl) {
            console.log('[Icon Converter] 浏览器端转换成功')
            return dataUrl
          }
          console.warn('[Icon Converter] 浏览器端转换失败，尝试降级')
          continue
        }

        const dataUrl = await convertIconViaServer(iconUrl)
        if (dataUrl) {
          return dataUrl
        }
        console.warn('[Icon Converter] 服务端转换失败，尝试降级')
      } catch (error) {
        console.error(`[Icon Converter] ${source === 'browser' ? '浏览器端' : '服务端'}转换失败:`, error)
      }
    }

    return null
  }

  /**
   * 将 Iconify 图标名称转换为 data URL（前端实现）
   */
  async function convertIconifyToDataUrl(iconName: string): Promise<string | null> {
    try {
      const config = useRuntimeConfig()
      
      // 解析 Iconify 图标名称
      const parts = iconName.split(':')
      const prefix = parts[0]
      const name = parts[1]
      const color = parts[2]
      
      if (!prefix || !name) {
        throw new Error(t('errors.invalidIconifyName'))
      }
      
      // 构建 Iconify API URL
      const apiUrl = color 
        ? `${iconifyApiUrl.value}/${prefix}/${name}.svg?color=${encodeURIComponent(color.startsWith('#') ? color : `#${color}`)}`
        : `${iconifyApiUrl.value}/${prefix}/${name}.svg`
      
      console.log('[Icon Converter] 从 Iconify 获取图标:', apiUrl)
      
      // 获取 SVG 内容
      const response = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'image/svg+xml,*/*;q=0.8'
        }
      })
      
      if (!response.ok) {
        throw new Error(t('errors.fetchIconifyFailed', { status: response.status, statusText: response.statusText }))
      }
      
      // 获取 SVG 文本
      const svgText = await response.text()
      
      // 将 SVG 转换为 DataURL
      const base64 = btoa(unescape(encodeURIComponent(svgText)))
      const dataUrl = `data:image/svg+xml;base64,${base64}`
      
      console.log(`[Icon Converter] Iconify 图标转换成功，大小: ${(svgText.length / 1024).toFixed(2)} KB`)
      
      return dataUrl
    } catch (error) {
      console.error('转换 Iconify 图标失败:', error)
      return null
    }
  }

  return {
    analyzeIcon,
    convertIconToDataUrl,
    isIconifyIcon
  }
}

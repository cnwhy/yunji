import { fetch, Agent, type Response } from 'undici'
// 图标选择规则（extractIcon / resolveUrl）抽到 shared 目录，浏览器端与 Worker 端共用同一份逻辑
import { extractIcon } from '../../shared/utils/icon-extract'
import { convertIconToDataUrl } from './icon-to-dataurl'

const timeout = 15000 // 页面抓取超时（大页面如 ~500KB 的站点需要更长时间）
const maxRedirectDepth = 5 // 最大重定向深度，防止无限循环

// 忽略 TLS 证书验证
const insecureAgent = new Agent({
  connect: {
    rejectUnauthorized: false // 关键配置：允许无效或自签名的证书
  }
});

const browserHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Accept-Encoding': 'gzip, deflate, br',
  'Connection': 'keep-alive',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Cache-Control': 'max-age=0'
}

/**
 * 分析网站图标，返回图标 URL（失败返回 null）
 * @param url 目标网站 URL
 * @param preferredSize 期望的图标尺寸（可选）
 */
export async function analyzeIcon(url: unknown, preferredSize?: unknown): Promise<string | null> {
  if (typeof url !== 'string' || !url) {
    throw new Error('请提供 URL')
  }

  return await analyzeIconWithRedirect(url, 0, typeof preferredSize === 'number' ? preferredSize : 64)
}

/**
 * 获取网页 HTML 内容
 * @param url 目标 URL
 * @param depth 当前重定向深度
 * @returns HTML 内容和最终 URL
 */
async function fetchHtml(url: string, depth: number = 0): Promise<{ html: string; finalUrl: URL }> {
  if (depth > maxRedirectDepth) {
    throw new Error(`重定向次数过多（超过 ${maxRedirectDepth} 次）`)
  }

  // 验证 URL 格式
  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    throw new Error('无效的 URL 格式')
  }

  // console.log(`[Icon Analyzer] 获取页面: ${parsedUrl.toString()} (深度: ${depth})`)

  const response = await fetch(parsedUrl.toString(), {
    headers: browserHeaders,
    signal: AbortSignal.timeout(timeout),
    dispatcher: insecureAgent,
    redirect: 'follow'
  })
  // 即使不是 200，也尝试分析返回的 HTML
  if (!response.ok) {
    // console.warn(`[Icon Analyzer] 页面返回 ${response.status} ${response.statusText}，但仍尝试分析图标`)
  }

  const html = await response.text()
  const finalUrl = new URL(response.url)
  // 如果发生了 HTTP 重定向，记录日志
  if (finalUrl.toString() !== parsedUrl.toString()) {
    // console.log(`[Icon Analyzer] HTTP 重定向: ${parsedUrl.toString()} -> ${finalUrl.toString()}`)
  }

  return { html, finalUrl }
  // 获取网页内容（自动跟随重定向）
}

/**
 * 分析图标（支持递归处理页面级重定向）
 * @param url 初始 URL
 * @param depth 当前递归深度
 * @param preferredSize 期望的图标尺寸（可选）
 * @returns 图标 URL 或 null
 */
async function analyzeIconWithRedirect(url: string, depth: number, preferredSize?: number): Promise<string | null> {
  // 获取 HTML 内容
  const { html, finalUrl } = await fetchHtml(url, depth)

  // 分析图标
  let result = extractIcon(html, finalUrl, preferredSize)

  // 如果检测到页面级重定向（meta refresh），递归获取
  if (result.redirectUrl) {
    // console.log(`[Icon Analyzer] 检测到页面级重定向，递归分析...`)
    return await analyzeIconWithRedirect(result.redirectUrl, depth + 1, preferredSize)
  }

  // 验证图标 URL 是否可用
  if (result.icon) {
    const isValid = await validateIconUrl(result.icon)
    if (!isValid) {
      // 带页面 Referer 再试一次：部分站点对图标直链做反向防盗链（要求 Referer 来自站点自身），
      // 浏览器渲染无法伪造 Referer，故直接转成 data URL 自包含返回
      const isValidWithReferer = await validateIconUrl(result.icon, "HEAD", finalUrl.origin)
      if (isValidWithReferer) {
        try {
          const converted = await convertIconToDataUrl(result.icon, finalUrl.origin)
          if (converted) return converted.dataUrl
        } catch {
          // 转换失败继续走降级
        }
      }
      // 尝试默认的 favicon.ico
      const fallbackIcon = `${finalUrl.origin}/favicon.ico`
      const fallbackValid = await validateIconUrl(fallbackIcon)
      if (fallbackValid) {
        return fallbackIcon
      }
      const fallbackValidWithReferer = await validateIconUrl(fallbackIcon, "HEAD", finalUrl.origin)
      if (fallbackValidWithReferer) {
        try {
          const converted = await convertIconToDataUrl(fallbackIcon, finalUrl.origin)
          if (converted) return converted.dataUrl
        } catch {
          // 转换失败返回 null
        }
      }
      return null
    }
  }

  return result.icon
}

/**
 * 验证图标 URL 是否可用
 * - content-type 为 image/* 时直接判定有效（HEAD 即可，无需下载）
 * - application/octet-stream / 无 content-type 时读取响应前部字节，按图片魔数判断
 * - 其余（text/* 等）判定无效，避免把 HTML 兜底页误当图标
 * @param referer 可选，传入页面 origin 以兼容反向防盗链（要求 Referer 来自站点自身）的图标
 */
async function validateIconUrl(iconUrl: string, method = "HEAD", referer?: string): Promise<boolean> {
  let response: Response
  try {
    const headers: Record<string, string> = {
      'User-Agent': browserHeaders['User-Agent']
    }
    if (referer) headers.Referer = referer
    response = await fetch(iconUrl, {
      method: method,
      headers,
      dispatcher: insecureAgent,
      signal: AbortSignal.timeout(3000) // 3秒超时
    })
  } catch (error) {
    if (method === "HEAD") {
      return await validateIconUrl(iconUrl, "GET", referer) // 有一些服务器只允许 GET 方法
    }
    return false
  }

  if (!response.ok) {
    if (method === "HEAD") {
      return await validateIconUrl(iconUrl, "GET", referer)
    }
    return false
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  // image/* 直接判定有效
  if (contentType.startsWith('image/')) return true
  // text/*（如 SPA 兜底返回 HTML）判定无效
  if (contentType.startsWith('text/')) return false

  // application/octet-stream / 无 content-type：HEAD 无法确认，降级 GET 读魔数
  if (method === "HEAD") {
    return await validateIconUrl(iconUrl, "GET", referer)
  }
  return await sniffImageBody(response)
}

/** 读取响应前部字节并判断是否为图片二进制流（魔数检测） */
async function sniffImageBody(response: Response): Promise<boolean> {
  if (!response.body) return false
  const reader = response.body.getReader()
  try {
    const { value, done } = await reader.read()
    if (done || !value || value.length < 4) return false
    return sniffImageBytes(value)
  } catch {
    return false
  } finally {
    await reader.cancel().catch(() => {})
  }
}

/** 常见图片格式魔数判断（PNG/JPEG/GIF/WebP/ICO/BMP/AVIF/SVG） */
function sniffImageBytes(b: Uint8Array): boolean {
  if (b.length < 4) return false
  // PNG: 89 50 4E 47
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true
  // JPEG: FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true
  // GIF: "GIF8"
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return true
  // WebP: "RIFF"...."WEBP"
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) return true
  // ICO: 00 00 01 00
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return true
  // BMP: "BM"
  if (b[0] === 0x42 && b[1] === 0x4d) return true
  // AVIF/HEIF: ISO BMFF 容器（...."ftyp"）
  if (b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return true
  // SVG（文本形式，常见于 octet-stream）：以 <svg / <?xml 开头
  const head = new TextDecoder().decode(b.subarray(0, 16)).trim().toLowerCase()
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return true
  return false
}

import { fetch, Agent } from 'undici'
// 图标选择规则（extractIcon / resolveUrl）抽到 shared 目录，浏览器端与 Worker 端共用同一份逻辑
import { extractIcon } from '../../shared/utils/icon-extract'

const timeout = 5000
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
      // console.warn(`[Icon Analyzer] 图标 URL 不可用: ${result.icon}，尝试备用方案`)
      // 尝试默认的 favicon.ico
      const fallbackIcon = `${finalUrl.origin}/favicon.ico`
      const fallbackValid = await validateIconUrl(fallbackIcon)
      if (fallbackValid) {
        return fallbackIcon
      }
      return null
    }
  }

  return result.icon
}

/**
 * 验证图标 URL 是否可用
 */
async function validateIconUrl(iconUrl: string, method = "HEAD"): Promise<boolean> {
  try {
    const response = await fetch(iconUrl, {
      method: method,
      headers: {
        'User-Agent': browserHeaders['User-Agent']
      },
      dispatcher: insecureAgent,
      signal: AbortSignal.timeout(3000) // 3秒超时
    })
    if(response.ok) {
      return true
    } else {
      throw false
    }
  } catch (error) {
    if(method === "HEAD"){
      return await validateIconUrl(iconUrl, "GET") // 有一些服务器只允许 GET 方法
    }else{
      return false
    }
  }
}

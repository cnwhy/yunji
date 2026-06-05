import { defineEventHandler, createError, readBody } from 'h3'
import {fetch, Agent} from 'undici'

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

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { url, preferredSize = 64 } = body

    if (!url) {
      throw new Error('请提供 URL')
    }

    // 获取 HTML 并分析图标（支持递归重定向）
    const icon = await analyzeIconWithRedirect(url, 0, preferredSize)

    return { icon }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: `分析图标失败: ${error.message}`
    })
  }
})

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
 * 从 HTML 中提取图标地址
 * @param html HTML 内容
 * @param baseUrl 基准 URL
 * @param preferredSize 期望的图标尺寸（可选，默认选择最大尺寸）
 */
function extractIcon(html: string, baseUrl: URL, preferredSize?: number): { icon: string | null; redirectUrl?: string } {
  // 1. 检查是否有 meta refresh 重定向
  const refreshPattern = /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["']\d+;\s*url=([^"']+)["'][^>]*>/i
  const refreshMatch = html.match(refreshPattern)
  
  if (refreshMatch && refreshMatch[1]) {
    const redirectUrl = resolveUrl(refreshMatch[1], baseUrl)
    if (redirectUrl) {
      // console.log(`[Icon Analyzer] 检测到页面重定向到: ${redirectUrl}`)
      return { icon: null, redirectUrl }
    }
  }
  
  // 2. 查找所有 link rel="icon" 相关的标签
  const allLinkTags = html.match(/<link[^>]*>/gi) || []
  const iconCandidates: Array<{ url: string; priority: number; size?: number }> = []
  
  for (const tag of allLinkTags) {
    // 跳过 mask-icon 和 manifest
    if (/rel=["']mask-icon["']/i.test(tag)) continue
    if (/rel=["']manifest["']/i.test(tag)) continue
    
    // 检查是否是 icon 或 alternate icon
    const isIcon = /rel=["'](?:shortcut )?icon["']/i.test(tag)
    const isAlternateIcon = /rel=["']alternate icon["']/i.test(tag)
    const isAppleTouchIcon = /rel=["']apple-touch-icon["']/i.test(tag)
    const isShortcutIcon = /rel=["']shortcut icon["']/i.test(tag)
    
    if (isIcon || isAlternateIcon || isAppleTouchIcon) {
      // 使用更精确的正则，只匹配完整的 href 属性（前面是空格或标签开始）
      const hrefMatch = tag.match(/(?:^|\s)href=["']([^"']+)["']/i)
      if (hrefMatch && hrefMatch[1]) {
        const iconUrl = resolveUrl(hrefMatch[1], baseUrl)
        if (iconUrl) {
          // 计算优先级
          let priority = 0
          let size: number | undefined
          
          // 检查是否有 sizes 属性
          const sizesMatch = tag.match(/sizes=["'](\d+)x(\d+)["']/i)
          if (sizesMatch && sizesMatch[1]) {
            size = parseInt(sizesMatch[1])
          }
          
          // 必须有文件扩展名，否则跳过
          const hasExtension = /\.(png|svg|ico|jpg|jpeg|webp|gif)$/i.test(iconUrl)
          if (!hasExtension) {
            continue // 跳过没有扩展名的 URL
          }
          // SVG 格式最高优先级（矢量图，任意尺寸都清晰）
          if (/\.svg$/i.test(iconUrl)) {
            priority = 1000
            // SVG 不需要考虑尺寸，始终最优
          }
          // PNG 格式次高优先级
          else if (/\.png$/i.test(iconUrl)) {
            priority = 500
            
            // 根据尺寸计算额外加分
            if (size) {
              if (preferredSize) {
                // 如果有期望尺寸，优先选择接近的尺寸
                const diff = Math.abs(size - preferredSize)
                // 差异越小，分数越高（最大 +100）
                priority += Math.max(0, 100 - diff)
              } else {
                // 如果没有期望尺寸，尺寸越大越好（最大 +100）
                priority += Math.min(size / 2, 100)
              }
            }
          }
          // ICO 格式中等优先级
          else if (/\.ico$/i.test(iconUrl)) {
            priority = 200
          }
          // 其他图片格式
          else {
            priority = 100
            if (size) {
              priority += Math.min(size / 2, 50)
            }
          }
          
          // shortcut icon 作为垫底，大幅降低优先级
          if (isShortcutIcon) {
            priority = Math.min(priority, 50) // 最多只能得 50 分
          }
          
          // alternate icon 额外加分
          if (isAlternateIcon) {
            priority += 30
          }
          
          // apple-touch-icon 额外加分
          if (isAppleTouchIcon) {
            priority += 25
          }
          
          iconCandidates.push({ url: iconUrl, priority, size })
        }
      }
    }
  }
  
  // 按优先级排序，返回最高的
  if (iconCandidates.length > 0) {
    iconCandidates.sort((a, b) => b.priority - a.priority)
    const bestIcon = iconCandidates[0]
    if (bestIcon) {
      const sizeInfo = bestIcon.size ? ` (${bestIcon.size}x${bestIcon.size})` : ''
      // console.log(`[Icon Analyzer] 找到 ${iconCandidates.length} 个候选图标，选择: ${bestIcon.url}${sizeInfo} (优先级: ${bestIcon.priority})`)
      return { icon: bestIcon.url }
    }
  }

  // 4. 使用默认的 favicon.ico
  const defaultFavicon = `${baseUrl.origin}/favicon.ico`
  return { icon: defaultFavicon }
}

/**
 * 解析相对 URL 为绝对 URL
 */
function resolveUrl(url: string, baseUrl: URL): string | null {
  try {
    // 如果已经是绝对 URL，直接返回
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url
    }
    
    // 解析相对 URL
    const resolved = new URL(url, baseUrl)
    return resolved.toString()
  } catch {
    return null
  }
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

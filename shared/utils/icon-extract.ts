/**
 * 站点图标解析共享逻辑
 *
 * 纯函数、零运行时依赖（不使用 undici / Buffer / Node API），
 * 因此可同时被服务端（server/utils/icon-analyzer.ts）与浏览器端
 * （app/composables/useBrowserIconFetcher.ts）复用，保证两端选图规则一致。
 */

export interface ExtractedIcon {
  icon: string | null
  redirectUrl?: string
}

/**
 * 解析相对 URL 为绝对 URL
 */
export function resolveUrl(url: string, baseUrl: URL): string | null {
  if (!url) return null
  const trimmed = url.trim()
  // 已经是绝对 URL，直接返回
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  // data URL 直接透传（部分站点把 favicon 内联在 HTML 中）
  if (trimmed.startsWith('data:')) {
    return trimmed
  }
  try {
    return new URL(trimmed, baseUrl).toString()
  } catch {
    return null
  }
}

/**
 * 从 HTML 中提取图标地址
 * @param html HTML 内容
 * @param baseUrl 基准 URL（通常为最终重定向后的页面 URL）
 * @param preferredSize 期望的图标尺寸（可选，默认选择最大尺寸）
 */
export function extractIcon(html: string, baseUrl: URL, preferredSize?: number): ExtractedIcon {
  // 1. 检查是否有 meta refresh 重定向
  const refreshPattern = /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["']\d+;\s*url=([^"']+)["'][^>]*>/i
  const refreshMatch = html.match(refreshPattern)

  if (refreshMatch && refreshMatch[1]) {
    const redirectUrl = resolveUrl(refreshMatch[1], baseUrl)
    if (redirectUrl) {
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

          const isDataUrl = iconUrl.startsWith('data:')

          // 必须有文件扩展名，否则跳过（data URL 例外）
          if (!isDataUrl) {
            const hasExtension = /\.(png|svg|ico|jpg|jpeg|webp|gif)$/i.test(iconUrl)
            if (!hasExtension) {
              continue // 跳过没有扩展名的 URL
            }
          }

          if (isDataUrl) {
            // 内联图标无需再请求，优先级最高
            priority = 1200
            if (/^data:image\/svg\+xml/i.test(iconUrl)) {
              priority = 1250
            }
          }
          // SVG 格式最高优先级（矢量图，任意尺寸都清晰）
          else if (/\.svg$/i.test(iconUrl)) {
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
      return { icon: bestIcon.url }
    }
  }

  // 4. 使用默认的 favicon.ico
  const defaultFavicon = `${baseUrl.origin}/favicon.ico`
  return { icon: defaultFavicon }
}

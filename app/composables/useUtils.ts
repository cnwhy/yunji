/**
 * 判断是否为内网地址
 */
export function isInternalUrl(hostname: string): boolean {
  if (!hostname) return false
  
  // 检查是否为 localhost 或 IP 地址
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return true
  }
  
  // 检查私有 IP 段
  const privateIpRegex = /^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.|169\.254\.)/
  if (privateIpRegex.test(hostname)) {
    return true
  }
  
  // 检查常见内网域名后缀
  const internalDomains = ['.local', '.internal', '.corp', '.lan', '.home']
  return internalDomains.some(domain => hostname.endsWith(domain))
}

/**
 * 获取网站 favicon - 使用多重策略
 */
export function getFavicon(url: string): string {
  if (!url) return ''
  try {
    const parsedUrl = new URL(url)
    const hostname = parsedUrl.hostname
    const baseUrl = `${parsedUrl.protocol}//${hostname}${parsedUrl.port ? ':' + parsedUrl.port : ''}`
    
    // 如果是内网地址，优先尝试直接获取 favicon.ico
    if (isInternalUrl(hostname)) {
      return `${baseUrl}/favicon.ico`
    }
    
    // 公网地址：使用 DuckDuckGo Icons
    return `https://icons.duckduckgo.com/ip3/${hostname}.ico`
  } catch {
    return ''
  }
}

/**
 * HTML 转义 - 防止 XSS 攻击
 */
export function escapeHtml(text: string): string {
  if (!text) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

/**
 * URL 验证
 */
export function isValidUrl(string: string): boolean {
  try {
    new URL(string)
    return true
  } catch (_) {
    return false
  }
}

// URL 智能填充工具

interface UrlParts {
  protocol: string
  host: string
  port: string
  path: string
}

// 解析 URL 为各个部分
function parseUrl(url: string): UrlParts | null {
  try {
    const urlObj = new URL(url)
    return {
      protocol: urlObj.protocol, // http: 或 https:
      host: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search + urlObj.hash
    }
  } catch {
    return null
  }
}

// 从 URL 中提取特征（用于匹配相似网站）
function extractUrlPattern(url: string): string | null {
  const parts = parseUrl(url)
  if (!parts) return null
  
  // 使用端口+路径作为特征
  const portPart = parts.port ? `:${parts.port}` : ''
  return `${portPart}${parts.path}`
}

// 智能填充其他环境的 URL（基于端口+路径模式）
function smartFillUrls(
  currentEnvId: string,
  currentUrl: string,
  environments: Array<{ id: string; name: string }>,
  existingSites: Array<{
    name: string
    site_urls?: Array<{ environment_id: string; url: string }>
  }>
): Record<string, string> {
  const result: Record<string, string> = {}
  
  // 解析当前输入的URL
  const currentParts = parseUrl(currentUrl)
  if (!currentParts) return result
  
  // 提取当前URL的模式（端口+路径）
  const currentPattern = extractUrlPattern(currentUrl)
  if (!currentPattern) return result
  
  // 查找具有相似模式的已有网站
  // 策略：找到其他环境中使用相同端口+路径模式的网站
  const similarSites = existingSites.filter(site => {
    if (!site.site_urls || site.site_urls.length === 0) return false
    
    // 检查是否有其他环境的URL与当前输入有相同的模式
    return site.site_urls.some(urlInfo => {
      if (urlInfo.environment_id === currentEnvId) return false
      const pattern = extractUrlPattern(urlInfo.url)
      return pattern === currentPattern
    })
  })
  
  if (similarSites.length === 0) return result
  
  // 从相似网站中学习其他环境的URL模式
  // 构建环境ID到主机名的映射
  const envHostMap: Record<string, Set<string>> = {}
  
  similarSites.forEach(site => {
    site.site_urls?.forEach(urlInfo => {
      const parts = parseUrl(urlInfo.url)
      if (!parts) return
      
      if (!envHostMap[urlInfo.environment_id]) {
        envHostMap[urlInfo.environment_id] = new Set()
      }
      const hostSet = envHostMap[urlInfo.environment_id]
      if (hostSet) {
        hostSet.add(parts.host)
      }
    })
  })
  
  // 为每个环境生成URL
  environments.forEach(env => {
    if (env.id === currentEnvId) {
      // 当前环境使用用户输入的URL
      result[env.id] = currentUrl
      return
    }
    
    // 获取该环境的主机名候选
    const hosts = envHostMap[env.id]
    if (!hosts || hosts.size === 0) return
    
    // 选择最常见的主机名（如果有多个）
    const host = Array.from(hosts)[0]
    
    // 构建新URL：保持协议、主机、端口、路径
    const portPart = currentParts.port ? `:${currentParts.port}` : ''
    result[env.id] = `${currentParts.protocol}//${host}${portPart}${currentParts.path}`
  })
  
  return result
}

// 更智能的URL推测（基于域名模式）
function inferUrlByDomainPattern(
  currentEnvId: string,
  currentUrl: string,
  environments: Array<{ id: string; name: string }>,
  existingSites: Array<{
    name: string
    site_urls?: Array<{ environment_id: string; url: string }>
  }>
): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  
  const currentParts = parseUrl(currentUrl)
  if (!currentParts) return result
  
  // 分析现有网站的域名映射关系
  // 例如：192.168.x.x <-> www.example.com
  // 使用 Set 来收集所有可能的主机名
  const domainMappings: Record<string, Record<string, Set<string>>> = {}
  
  existingSites.forEach(site => {
    if (!site.site_urls || site.site_urls.length < 2) return
    
    // 收集该网站所有环境的URL
    const envUrls: Record<string, UrlParts> = {}
    site.site_urls.forEach(urlInfo => {
      const parts = parseUrl(urlInfo.url)
      if (parts) {
        envUrls[urlInfo.environment_id] = parts
      }
    })
    
    // 建立环境间的域名映射
    const envIds = Object.keys(envUrls)
    for (let i = 0; i < envIds.length; i++) {
      for (let j = i + 1; j < envIds.length; j++) {
        const env1 = envIds[i] as string
        const env2 = envIds[j] as string
        
        if (!domainMappings[env1]) domainMappings[env1] = {}
        if (!domainMappings[env2]) domainMappings[env2] = {}
        
        if (!domainMappings[env1][env2]) domainMappings[env1][env2] = new Set()
        if (!domainMappings[env2][env1]) domainMappings[env2][env1] = new Set()
        
        // 记录主机名映射
        const url1 = envUrls[env1]
        const url2 = envUrls[env2]
        if (url1 && url2) {
          domainMappings[env1][env2].add(url2.host)
          domainMappings[env2][env1].add(url1.host)
        }
      }
    }
  })
  
  // 使用映射关系推测其他环境的URL
  environments.forEach(env => {
    if (env.id === currentEnvId) {
      result[env.id] = [currentUrl]
      return
    }
    
    // 如果找到了域名映射
    if (domainMappings[currentEnvId]?.[env.id]) {
      const hosts = domainMappings[currentEnvId][env.id]
      if (hosts) {
        result[env.id] = Array.from(hosts).map(host => {
          const portPart = currentParts.port ? `:${currentParts.port}` : ''
          return `${currentParts.protocol}//${host}${portPart}${currentParts.path}`
        })
      }
    }
  })
  
  return result
}

/**
 * 获取所有可能的URL建议（用于浮层显示）
 */
export function getAllUrlSuggestions(
  currentEnvId: string,
  currentUrl: string,
  environments: Array<{ id: string; name: string }>,
  existingSites: Array<{
    name: string
    site_urls?: Array<{ environment_id: string; url: string }>
  }>
): Record<string, string[]> {
  // 首先尝试基于域名模式的推测
  const domainBasedResult = inferUrlByDomainPattern(
    currentEnvId,
    currentUrl,
    environments,
    existingSites
  )
  
  // 如果域名模式有结果，返回所有可能
  if (Object.keys(domainBasedResult).length > 1) {
    return domainBasedResult
  }
  
  // 否则使用通用模式匹配（转换为数组格式）
  const smartResult = smartFillUrls(currentEnvId, currentUrl, environments, existingSites)
  const arrayResult: Record<string, string[]> = {}
  Object.entries(smartResult).forEach(([envId, url]) => {
    arrayResult[envId] = [url]
  })
  return arrayResult
}

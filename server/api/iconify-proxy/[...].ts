import { defineEventHandler, getRouterParam, sendProxy } from 'h3'

/**
 * Iconify API 反代路由
 * 用于代理所有 Iconify API 请求，支持自定义 API 地址
 * 
 * 使用方式:
 * - /api/iconify-proxy/collections -> iconifyApiUrl/collections (或默认 https://api.iconify.design)
 * - /api/iconify-proxy/search?query=home -> iconifyApiUrl/search?query=home
 * - /api/iconify-proxy/mdi/home.svg -> iconifyApiUrl/mdi/home.svg
 */
export default defineEventHandler(async (event) => {
  // 获取运行时配置
  const config = useRuntimeConfig()
  
  // 获取剩余路径
  const path = getRouterParam(event, '_') || ''
  
  // 获取查询参数
  const query = event.node.req.url?.split('?')[1] || ''
  
  // 构建目标 URL：优先使用运行时配置的 iconifyApiUrl，否则使用默认地址
  const iconifyApiUrl = config.public.iconifyApiUrl || 'https://api.iconify.design'
  const targetUrl = `${iconifyApiUrl}/${path}${query ? '?' + query : ''}`
  
  console.log(`[Iconify Proxy] 代理请求: ${targetUrl}`)
  
  // 转发请求到 Iconify API
  return sendProxy(event, targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
    fetchOptions: {
      redirect: 'follow'
    }
  })
})

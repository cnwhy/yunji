import { defineEventHandler, createError, readBody } from 'h3'

const timeout = 10000 // 10秒超时

// 浏览器请求头
const browserHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'image/*,*/*;q=0.8',
}

/**
 * 判断是否是 Iconify 图标名称格式
 * 格式: prefix:name 或 prefix:name:color (颜色可以是 #RRGGBB 或 RRGGBB)
 */
function isIconifyIcon(iconName: string): boolean {
  // 支持两种颜色格式：带 # 和不带 #
  return /^[a-z0-9-]+:[a-z0-9-]+(:#?[a-fA-F0-9]{6})?$/.test(iconName)
}

/**
 * 从 Iconify 图标名称中提取信息
 * @returns { prefix, name, color } 或 null
 */
function parseIconifyIcon(iconName: string): { prefix: string; name: string; color?: string } | null {
  const parts = iconName.split(':')
  if (parts.length < 2 || parts.length > 3) return null
  
  const result: { prefix: string; name: string; color?: string } = {
    prefix: parts[0] as string,
    name: parts[1] as string
  }
  
  if (parts.length === 3) {
    // 确保颜色以 # 开头（API 需要带 # 的颜色）
    const rawColor = parts[2]
    if (rawColor) {
      let colorValue = rawColor
      if (!colorValue.startsWith('#')) {
        colorValue = `#${colorValue}`
      }
      result.color = colorValue
    }
  }
  
  return result
}

/**
 * 将 Iconify 图标转换为 SVG DataURL
 */
async function iconifyToDataUrl(prefix: string, name: string, color?: string): Promise<string> {
  // 构建 Iconify API URL
  let url = `https://api.iconify.design/${prefix}/${name}.svg`
  
  // 如果有颜色参数，添加颜色（parseIconifyIcon 已确保带 # 号）
  if (color) {
    url += `?color=${encodeURIComponent(color)}`
  }
  
  console.log(`[Icon to DataURL] 从 Iconify 获取图标: ${url}`)
  
  // 获取 SVG 内容
  const response = await fetch(url, {
    headers: browserHeaders,
    signal: AbortSignal.timeout(timeout),
    redirect: 'follow'
  })
  
  if (!response.ok) {
    throw new Error(`获取 Iconify 图标失败: ${response.status} ${response.statusText}`)
  }
  
  // 获取 SVG 文本
  const svgText = await response.text()
  
  // 将 SVG 转换为 DataURL
  const base64 = Buffer.from(svgText).toString('base64')
  const dataUrl = `data:image/svg+xml;base64,${base64}`
  
  console.log(`[Icon to DataURL] Iconify 图标转换成功，大小: ${(svgText.length / 1024).toFixed(2)} KB`)
  
  return dataUrl
}

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { url } = body

    if (!url) {
      throw new Error('请提供图标 URL 或 Iconify 图标名称')
    }

    let dataUrl: string
    let size: number
    let contentType: string

    // 判断是否是 Iconify 图标名称格式
    if (isIconifyIcon(url)) {
      // Iconify 图标名称格式：prefix:name 或 prefix:name:color
      const parsed = parseIconifyIcon(url)
      if (!parsed) {
        throw new Error('无效的 Iconify 图标名称格式')
      }
      
      dataUrl = await iconifyToDataUrl(parsed.prefix, parsed.name, parsed.color)
      const base64Part = dataUrl.split(',')[1]
      size = base64Part ? Buffer.from(base64Part, 'base64').length : 0
      contentType = 'image/svg+xml'
    } else {
      // 传统 URL 格式
      // 验证 URL 格式
      let parsedUrl: URL
      try {
        parsedUrl = new URL(url)
      } catch {
        throw new Error('无效的 URL 格式')
      }

      // 只允许 http 和 https 协议
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('只支持 HTTP 和 HTTPS 协议')
      }

      console.log(`[Icon to DataURL] 获取图标: ${parsedUrl.toString()}`)

      // 获取图标内容
      const response = await fetch(parsedUrl.toString(), {
        headers: browserHeaders,
        signal: AbortSignal.timeout(timeout),
        redirect: 'follow'
      })

      if (!response.ok) {
        throw new Error(`获取图标失败: ${response.status} ${response.statusText}`)
      }

      // 获取 Content-Type
      contentType = response.headers.get('content-type') || 'image/png'
      
      // 检查是否是图片类型
      if (!contentType.startsWith('image/')) {
        throw new Error(`返回的内容不是图片: ${contentType}`)
      }

      // 获取二进制数据
      const arrayBuffer = await response.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)

      // 转换为 base64
      const base64 = buffer.toString('base64')

      // 构建 data URL
      dataUrl = `data:${contentType};base64,${base64}`
      size = buffer.length

      console.log(`[Icon to DataURL] 转换成功，大小: ${(size / 1024).toFixed(2)} KB`)
    }

    return { 
      dataUrl,
      size,
      contentType
    }
  } catch (error: any) {
    console.error('[Icon to DataURL] 错误:', error.message)
    throw createError({
      statusCode: 500,
      message: `转换图标失败: ${error.message}`
    })
  }
})

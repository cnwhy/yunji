import { defineEventHandler, createError, readBody } from 'h3'

const timeout = 10000 // 10秒超时

// 浏览器请求头
const browserHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'image/*,*/*;q=0.8',
}

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { url } = body

    if (!url) {
      throw new Error('请提供图标 URL')
    }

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
    const contentType = response.headers.get('content-type') || 'image/png'
    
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
    const dataUrl = `data:${contentType};base64,${base64}`
    const size = buffer.length

    console.log(`[Icon to DataURL] 转换成功，大小: ${(size / 1024).toFixed(2)} KB`)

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

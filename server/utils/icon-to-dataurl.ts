const timeout = 10000

const browserHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'image/*,*/*;q=0.8',
}

export async function convertIconToDataUrl(url: unknown, referer?: string) {
  if (typeof url !== 'string' || !url) {
    throw new Error('请提供图标 URL')
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    throw new Error('无效的 URL 格式')
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('只支持 HTTP 和 HTTPS 协议')
  }

  console.log(`[Icon to DataURL] 获取图标: ${parsedUrl.toString()}`)

  const headers: Record<string, string> = { ...browserHeaders }
  // 部分站点对图标直链做反向防盗链（要求 Referer 来自站点自身），
  // 传入页面 origin 伪装 Referer 以兼容这类站点
  if (referer) headers.Referer = referer

  const response = await fetch(parsedUrl.toString(), {
    headers,
    signal: AbortSignal.timeout(timeout),
    redirect: 'follow'
  })

  if (!response.ok) {
    throw new Error(`获取图标失败: ${response.status} ${response.statusText}`)
  }

  const contentType = response.headers.get('content-type') || 'image/png'
  if (!contentType.startsWith('image/')) {
    throw new Error(`返回的内容不是图片: ${contentType}`)
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`

  console.log(`[Icon to DataURL] 转换成功，大小: ${(buffer.length / 1024).toFixed(2)} KB`)

  return {
    dataUrl,
    size: buffer.length,
    contentType
  }
}
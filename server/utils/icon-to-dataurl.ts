import { Jimp } from 'jimp'

const timeout = 10000

const browserHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'image/*,*/*;q=0.8',
}

// data URL 原始字节超过该阈值才做缩放压缩
const OPTIMIZE_THRESHOLD = 32 * 1024
// 缩放目标尺寸：图标展示最多几十像素，128 足够
const OPTIMIZE_SIZE = 128
// jimp 可解码且适合缩放的栅格格式；SVG/ICO/GIF 动画等原样保留
const OPTIMIZABLE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

/**
 * 压缩过大的 data URL 图标：仅当为 base64 栅格图、字节超阈值且尺寸超限时才缩放到 128px，
 * 输出统一为 PNG（保留透明）。任何异常或不适用的格式原样返回，绝不破坏用户数据。
 */
export async function optimizeIconDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) return dataUrl
  const metaEnd = dataUrl.indexOf(',')
  if (metaEnd === -1) return dataUrl
  const meta = dataUrl.slice(5, metaEnd)
  const mime = meta.split(';')[0] ?? ''
  if (!OPTIMIZABLE_TYPES.includes(mime) || !meta.includes('base64')) return dataUrl

  let buffer: Buffer
  try {
    buffer = Buffer.from(dataUrl.slice(metaEnd + 1), 'base64')
  } catch {
    return dataUrl
  }
  if (buffer.length <= OPTIMIZE_THRESHOLD) return dataUrl

  try {
    const image = await Jimp.read(buffer)
    if (image.width <= OPTIMIZE_SIZE && image.height <= OPTIMIZE_SIZE) return dataUrl
    image.resize({ w: OPTIMIZE_SIZE, h: OPTIMIZE_SIZE })
    const out = await image.getBuffer('image/png')
    return `data:image/png;base64,${out.toString('base64')}`
  } catch {
    return dataUrl
  }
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
  const dataUrl = await optimizeIconDataUrl(`data:${contentType};base64,${buffer.toString('base64')}`)

  console.log(`[Icon to DataURL] 转换成功，大小: ${(buffer.length / 1024).toFixed(2)} KB`)

  return {
    dataUrl,
    size: buffer.length,
    contentType
  }
}
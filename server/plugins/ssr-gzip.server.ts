import { defineNitroPlugin } from 'nitropack/runtime'
import { gzipSync } from 'node:zlib'
import { getHeader } from 'h3'

/**
 * SSR 响应压缩（默认关闭）
 *
 * Nuxt/Nitro 不会压缩 SSR 生成的 HTML：首页实测 511 KB（本地大数据集 990 KB）
 * 全是纯文本，一个字节都没压。开启后 990 KB → 84 KB（-91%），大页面尤其明显。
 *
 * 启用方式：SSR_GZIP=1（docker-compose environment 里加一行即可）。
 * 如果前面已经有 nginx / traefik 做 gzip/brotli，就不要开这个，避免压两次。
 *
 * 注意：压缩本身要花 CPU（约 5~15 ms/页），所以最好配合下面的缓存一起用，
 * 让压缩只发生在回源的那一次。
 */
export default defineNitroPlugin((nitroApp) => {
  if ((process.env.SSR_GZIP ?? '') !== '1') return

  nitroApp.hooks.hook('render:response', (response: any, { event }: any) => {
    const body = response.body
    if (typeof body !== 'string' || body.length < 2048) return
    if (!String(getHeader(event, 'accept-encoding') || '').includes('gzip')) return

    const buf = gzipSync(Buffer.from(body, 'utf8'), { level: 4 })
    response.body = buf
    response.headers = {
      ...(response.headers || {}),
      'content-encoding': 'gzip',
      'content-length': String(buf.length),
      vary: 'Accept-Encoding'
    }
  })
})

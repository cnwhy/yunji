import { defineWebSocketHandler } from 'h3'
import { getSessionById } from '#server/utils'
import { convertIconToDataUrl } from '#server/utils/icon-to-dataurl'

function getSessionId(cookieHeader: string | null): string | null {
  const cookie = cookieHeader?.split(';').map(part => part.trim()).find(part => part.startsWith('sessionid='))
  return cookie ? cookie.slice('sessionid='.length) : null
}

export default defineWebSocketHandler({
  async upgrade(request) {
    const sessionId = getSessionId(request.headers.get('cookie'))
    const session = sessionId ? await getSessionById(sessionId) : null

    if (!session || session.expires_at <= Date.now() || session.is_disabled) {
      return new Response('未登录', { status: 401 })
    }
  },

  async message(peer, message) {
    let requestId: unknown

    try {
      const payload = message.json<{ requestId?: unknown; url?: unknown }>()
      requestId = payload?.requestId

      if (typeof requestId !== 'string' || requestId.length === 0 || requestId.length > 128) {
        throw new Error('requestId 必须是 1 到 128 个字符')
      }

      const result = await convertIconToDataUrl(payload.url)
      peer.send(JSON.stringify({ requestId, ok: true, ...result }))
    } catch (error) {
      peer.send(JSON.stringify({
        requestId: typeof requestId === 'string' ? requestId : null,
        ok: false,
        error: error instanceof Error ? error.message : '转换图标失败'
      }))
    }
  }
})

import { defineWebSocketHandler } from 'h3'
import { analyzeIcon } from '#server/utils/icon-analyzer'

export default defineWebSocketHandler({
  async message(peer, message) {
    let requestId: unknown

    try {
      const payload = message.json<{ requestId?: unknown; url?: unknown; preferredSize?: unknown }>()
      requestId = payload?.requestId

      if (typeof requestId !== 'string' || requestId.length === 0 || requestId.length > 128) {
        throw new Error('requestId 必须是 1 到 128 个字符')
      }

      const icon = await analyzeIcon(payload.url, typeof payload.preferredSize === 'number' ? payload.preferredSize : undefined)
      peer.send(JSON.stringify({ requestId, ok: true, icon }))
    } catch (error) {
      peer.send(JSON.stringify({
        requestId: typeof requestId === 'string' ? requestId : null,
        ok: false,
        error: error instanceof Error ? error.message : '分析图标失败'
      }))
    }
  }
})

/**
 * 服务端消息入口：类型 + 从 messages.json（由 scripts/generate-i18n.mjs 生成）导出数据
 */
import messages from './messages.json'

export type ServerLocale = 'zh-CN' | 'en-US'
export type ServerMessageKey = keyof typeof messages['zh-CN']

export const serverMessages: Record<ServerLocale, Record<ServerMessageKey, string>> = messages

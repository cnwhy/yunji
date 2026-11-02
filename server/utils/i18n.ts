import { getCookie, getRequestHeader } from 'h3'
import { serverMessages, type ServerLocale, type ServerMessageKey } from '#server/i18n'

type Params = Record<string, string | number>

/**
 * 解析当前请求的语言：locale cookie → Accept-Language → zh-CN
 */
export function getLocale(event: any): ServerLocale {
  const cookie = getCookie(event, 'locale')
  if (cookie === 'zh-CN' || cookie === 'en-US') return cookie

  const accept = getRequestHeader(event, 'accept-language') || ''
  const lang = accept.split(',')[0]?.trim().toLowerCase() || ''
  return lang.startsWith('en') ? 'en-US' : 'zh-CN'
}

/** 按当前请求语言取服务端消息，并做 {key} 插值 */
export function tServer(event: any, key: ServerMessageKey, params?: Params): string {
  const locale = getLocale(event)
  let text = serverMessages[locale][key] ?? serverMessages['zh-CN'][key] ?? key
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v))
    }
  }
  return text
}

/**
 * 把图标分析/转换工具抛出的中文错误映射为当前语言。
 * 这些工具函数拿不到 event（内部未接请求上下文），在端点层统一翻译。
 */
const ICON_ERROR_PATTERNS: Array<[RegExp, ServerMessageKey, (m: RegExpMatchArray) => Params | undefined]> = [
  [/^请提供 URL$/, 'server.icon.urlRequired', () => undefined],
  [/^无效的 URL 格式$/, 'server.icon.invalidUrl', () => undefined],
  [/^重定向次数过多（超过 (\d+) 次）$/, 'server.icon.tooManyRedirects', (m) => ({ count: m[1]! })],
  [/^请提供图标 URL$/, 'server.icon.iconUrlRequired', () => undefined],
  [/^只支持 HTTP 和 HTTPS 协议$/, 'server.icon.httpOnly', () => undefined],
  [/^获取图标失败: (.+)$/, 'server.icon.fetchFailed', (m) => ({ detail: m[1]! })],
  [/^返回的内容不是图片: (.+)$/, 'server.icon.notImage', (m) => ({ type: m[1]! })]
]

export function localizeIconError(event: any, message: string): string {
  for (const [pattern, key, params] of ICON_ERROR_PATTERNS) {
    const match = message.match(pattern)
    if (match) {
      return tServer(event, key, params(match))
    }
  }
  return message
}

/**
 * 把备份解析/恢复工具抛出的中文错误映射为当前语言（工具函数拿不到 event）。
 */
const BACKUP_ERROR_PATTERNS: Array<[RegExp, ServerMessageKey, (m: RegExpMatchArray) => Params | undefined]> = [
  [/^备份文件格式无效（不是 JSON 对象）$/, 'server.backup.notJson', () => undefined],
  [/^不是有效的云笈备份文件（format 不匹配）$/, 'server.backup.notYunji', () => undefined],
  [/^不支持的备份版本：(.+)$/, 'server.backup.unsupportedVersion', (m) => ({ version: m[1]! })],
  [/^备份文件缺少 data 字段$/, 'server.backup.missingData', () => undefined],
  [/^备份文件缺少 (.+) 数据表$/, 'server.backup.missingTable', (m) => ({ table: m[1]! })],
  [/^备份文件缺少 user_settings 数据表$/, 'server.backup.missingSettings', () => undefined],
  [/^备份文件中没有空间数据$/, 'server.backup.noUsers', () => undefined],
  [/^备份文件中的空间数据不完整（缺少 id\/username\/password_hash\/role）$/, 'server.backup.incompleteUsers', () => undefined],
  [/^没有接收到文件数据$/, 'server.backup.noFileData', () => undefined],
  [/^Postgres 模式不支持文件替换，请使用 JSON 备份恢复$/, 'server.backup.pgFileReplace', () => undefined]
]

export function localizeBackupError(event: any, message: string): string {
  for (const [pattern, key, params] of BACKUP_ERROR_PATTERNS) {
    const match = message.match(pattern)
    if (match) {
      return tServer(event, key, params(match))
    }
  }
  return message
}

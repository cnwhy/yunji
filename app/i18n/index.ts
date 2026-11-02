import languages from './languages.json'
import type zhCN from './zh-CN.json'

export type Locale = (typeof languages)[number]['lang']
export type MessageKey = keyof typeof zhCN

export interface LanguageOption {
  lang: Locale
  label: string
}

/** 支持的语言列表（由 scripts/generate-i18n.mjs 从 CSV 表头生成，不再硬编码） */
export const LANGUAGES: LanguageOption[] = languages

// 按需加载的语言消息缓存：lang -> 消息表
const cache = new Map<Locale, Record<MessageKey, string>>()

// 懒加载各语言 JSON，首次用到某个语言时才请求对应 chunk（languages.json 已静态引入，这里排除）
const allLoaders = import.meta.glob('./*.json', {
  eager: false,
  import: 'default'
}) as Record<string, () => Promise<Record<MessageKey, string>>>

const { './languages.json': _languages, ...loaders } = allLoaders

const FALLBACK_LOCALE = 'zh-CN' as Locale

export async function loadMessages(locale: Locale): Promise<Record<MessageKey, string>> {
  const cached = cache.get(locale)
  if (cached) return cached

  const loader = loaders[`./${locale}.json`]
  if (!loader) throw new Error(`Unsupported locale: ${locale}`)

  const table = await loader()
  cache.set(locale, table)

  // 默认语言始终作为回退表缓存：部分翻译的语言缺失 key 时回退到中文，而不是显示 key 原文
  if (locale !== FALLBACK_LOCALE && !cache.has(FALLBACK_LOCALE)) {
    const fallbackLoader = loaders[`./${FALLBACK_LOCALE}.json`]
    if (fallbackLoader) {
      cache.set(FALLBACK_LOCALE, await fallbackLoader())
    }
  }

  return table
}

export function isValidLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LANGUAGES.some((l) => l.lang === value)
}

/**
 * 从 Accept-Language（或 navigator.language）解析初始语言：
 * 按用户偏好顺序匹配支持的语言，未匹配时回退到语言列表第一个（zh-CN）。
 */
export function detectLocale(acceptLanguage: string): Locale {
  const preferred = (acceptLanguage || '')
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase())
    .filter(Boolean)

  for (const p of preferred) {
    for (const { lang } of LANGUAGES) {
      const base = lang.split('-')[0]!.toLowerCase()
      if (p === lang.toLowerCase() || p.startsWith(base)) return lang
    }
  }
  return LANGUAGES[0]?.lang ?? 'zh-CN'
}

type Params = Record<string, string | number>

export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const fallback = cache.get(FALLBACK_LOCALE) ?? {}
  const table = cache.get(locale) ?? fallback
  let text = table[key] || fallback[key] || key

  // 管道语法支持单复数：{count} site|{count} sites（中文不拆分）
  if (params?.count !== undefined && text.includes('|')) {
    const parts = text.split('|')
    text = params.count === 1 ? parts[0]! : parts[1] ?? parts[0]!
  }

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v))
    }
  }

  return text
}

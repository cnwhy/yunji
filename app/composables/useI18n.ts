import {
  LANGUAGES,
  isValidLocale,
  detectLocale,
  translate,
  loadMessages,
  type Locale,
  type MessageKey,
  type LanguageOption
} from '~/i18n'

const LOCALE_KEY = 'locale'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 年

type Params = Record<string, string | number>

/**
 * 全局语言状态：cookie 持久化（SSR 首屏即正确语言），本地切换后立即生效。
 * 支持的语言由 i18n/languages.csv 表头决定，消息文件按需动态加载。
 * 检测优先级：cookie → Accept-Language（服务端）/ navigator.language（客户端）→ 语言列表第一个。
 */
export function useI18n() {
  const cookie = useCookie<Locale>(LOCALE_KEY, {
    maxAge: COOKIE_MAX_AGE,
    path: '/',
    sameSite: 'lax'
  })

  const state = useState<Locale>('locale', () => {
    if (isValidLocale(cookie.value)) return cookie.value
    if (import.meta.server) {
      const headers = useRequestHeaders(['accept-language'])
      return detectLocale(headers['accept-language'] || '')
    }
    if (import.meta.client && typeof navigator !== 'undefined') {
      return detectLocale(navigator.language || '')
    }
    return LANGUAGES[0]?.lang ?? 'zh-CN'
  })

  const locale = computed<Locale>({
    get: () => state.value,
    set: (value) => {
      if (!isValidLocale(value)) return
      state.value = value
      cookie.value = value
    }
  })

  const t = (key: MessageKey, params?: Params): string => translate(locale.value, key, params)

  /** 切换到指定语言（消息未加载时先加载，避免切换后出现 key 原文） */
  const setLocale = async (value: Locale) => {
    if (!isValidLocale(value) || value === locale.value) return
    await loadMessages(value)
    locale.value = value
  }

  /** 在语言列表里循环切换 */
  const toggleLocale = async () => {
    const idx = LANGUAGES.findIndex((l) => l.lang === locale.value)
    const next = LANGUAGES[(idx + 1) % LANGUAGES.length]
    if (next) await setLocale(next.lang)
  }

  /** 当前语言选项（含 label） */
  const currentLanguage = computed<LanguageOption | undefined>(() =>
    LANGUAGES.find((l) => l.lang === locale.value)
  )

  /** 相对时间：与旧实现的「刚刚 / N 分钟前」口径一致，按当前语言输出 */
  const formatRelativeTime = (dateStr?: string): string => {
    if (!dateStr) return '-'
    const date = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - date.getTime()

    if (diff < 60 * 1000) return t('time.justNow')
    if (diff < 60 * 60 * 1000) return t('time.minutesAgo', { count: Math.floor(diff / (60 * 1000)) })
    if (diff < 24 * 60 * 60 * 1000) return t('time.hoursAgo', { count: Math.floor(diff / (60 * 60 * 1000)) })
    if (diff < 7 * 24 * 60 * 60 * 1000) return t('time.daysAgo', { count: Math.floor(diff / (24 * 60 * 60 * 1000)) })
    return date.toLocaleDateString(locale.value)
  }

  return { locale, setLocale, toggleLocale, t, formatRelativeTime, languages: LANGUAGES, currentLanguage }
}

const THEME_KEY = 'theme';
// 客户端提示：由服务端通过 Accept-CH 响应头声明（见 server/middleware/client-hints.ts）
const COLOR_SCHEME_HINT = 'sec-ch-prefers-color-scheme'

const applyTheme = (newTheme: 'light' | 'dark') => {
  useHead({
    htmlAttrs: {
      'data-theme': newTheme
    }
  })
}

export function initTheme() {
  const { theme } = useTheme();
  const themeCookie = useCookie<'light' | 'dark'>(THEME_KEY, {
    maxAge: 60 * 60 * 24 * 365, // 1年
    path: '/',
    sameSite: 'lax'
  })

  // 1. 已保存的主题（cookie）优先级最高
  const savedTheme = themeCookie.value
  if (savedTheme === 'light' || savedTheme === 'dark') {
    theme.value = savedTheme
    return
  }

  // 2. SSR：读取 Sec-CH-Prefers-Color-Scheme 客户端提示，首屏即确定主题，避免闪烁
  if (import.meta.server) {
    const headers = useRequestHeaders([COLOR_SCHEME_HINT])
    const hint = headers[COLOR_SCHEME_HINT]
    if (hint === 'light' || hint === 'dark') {
      theme.value = hint
    }
    // 没有提示时保持默认（light），交由客户端回退判断，避免在服务端写入错误的 cookie
    return
  }

  // 3. 客户端：回退到系统偏好
  const prefersDark = window?.matchMedia?.('(prefers-color-scheme: dark)')?.matches
  theme.value = prefersDark ? 'dark' : 'light'
}



export function useTheme() {
  const baseData = useState<'dark' | 'light'>(THEME_KEY, () => 'light')
  const theme = computed({
    get: () => baseData.value,
    set: (value) => {
      if (value === 'light' || value === 'dark') {
        baseData.value = value
        const themeCookie = useCookie<'light' | 'dark'>(THEME_KEY, {
          maxAge: 60 * 60 * 24 * 365, // 1年
          path: '/',
          sameSite: 'lax'
        })
        themeCookie.value = value
        applyTheme(value)
      }
    }
  })
  const toggleTheme = () => {
    const newTheme = theme.value === 'light' ? 'dark' : 'light';
    theme.value = newTheme;
  }
  return {
    baseData,
    theme,
    toggleTheme,
  };
}
const THEME_KEY = 'theme';

const applyTheme = (newTheme: 'light' | 'dark') => {
  useHead({
    htmlAttrs: {
      'data-theme': newTheme
    }
  })
}

export function initTheme() {
  console.log('[initTheme] initTheme')
  const { theme } = useTheme();
  let finalTheme: 'light' | 'dark' = 'light'
  const themeCookie = useCookie<'light' | 'dark'>(THEME_KEY, {
    maxAge: 60 * 60 * 24 * 365, // 1年
    path: '/',
    sameSite: 'lax'
  })
  const savedTheme = themeCookie.value

  if (savedTheme && (savedTheme === 'light' || savedTheme === 'dark')) {
    finalTheme = savedTheme
    theme.value = finalTheme
  } else if (import.meta.client) {
    console.log('[initTheme] import.meta.client')
    // 如果 cookie 中没有，检查系统偏好
    const prefersDark = window?.matchMedia?.('(prefers-color-scheme: dark)')?.matches
    finalTheme = prefersDark ? 'dark' : 'light'
    theme.value = finalTheme
  }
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
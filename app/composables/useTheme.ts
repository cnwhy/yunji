/**
 * 主题管理 Composable
 */

// 使用全局状态确保所有组件共享同一个主题
let globalTheme: Ref<'light' | 'dark'> | null = null
let toggleThemeFn: (() => void) | null = null
let initThemeFn: (() => void) | null = null

export const useTheme = () => {
  // 如果已经创建过，直接返回
  if (globalTheme && toggleThemeFn && initThemeFn) {
    return {
      theme: globalTheme,
      toggleTheme: toggleThemeFn,
      initTheme: initThemeFn
    }
  }
  
  // 首次创建
  const theme = ref<'light' | 'dark'>('light')
  globalTheme = theme

  // 应用主题
  const applyTheme = (newTheme: 'light' | 'dark') => {
    if (process.client) {
      document.documentElement.setAttribute('data-theme', newTheme)
    }
  }

  // 初始化主题
  const initTheme = () => {
    if (process.client) {
      const saved = localStorage.getItem('theme') as 'light' | 'dark' | null
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      theme.value = saved || (prefersDark ? 'dark' : 'light')
      applyTheme(theme.value)
    }
  }
  initThemeFn = initTheme

  // 切换主题
  const toggleTheme = () => {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
    applyTheme(theme.value)
    
    if (process.client) {
      localStorage.setItem('theme', theme.value)
    }
  }
  toggleThemeFn = toggleTheme

  // 客户端自动初始化
  if (process.client) {
    initTheme()
  }

  return {
    theme,
    toggleTheme,
    initTheme
  }
}

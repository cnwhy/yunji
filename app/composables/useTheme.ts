/**
 * 主题管理 Composable
 */

import { useCookie, useHead } from '#app'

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

  // 应用主题到 DOM（仅客户端）
  const applyTheme = (newTheme: 'light' | 'dark') => {
    if (process.client) {
      document.documentElement.setAttribute('data-theme', newTheme)
    }
  }

  // 初始化主题
  const initTheme = () => {
    let finalTheme: 'light' | 'dark' = 'light'
    
    // SSR 时从 payload 中获取主题（middleware 已经设置了 htmlAttrs）
    if (import.meta.server) {
      const nuxtApp = useNuxtApp()
      const payloadTheme = nuxtApp.payload.theme as 'light' | 'dark' | undefined
      if (payloadTheme && (payloadTheme === 'light' || payloadTheme === 'dark')) {
        finalTheme = payloadTheme
      }
      theme.value = finalTheme
      return
    }
    
    // 客户端初始化
    if (process.client) {
      // 优先从 cookie 读取
      const themeCookie = useCookie<'light' | 'dark'>('theme', {
        maxAge: 60 * 60 * 24 * 365, // 1年
        path: '/',
        sameSite: 'lax'
      })
      
      const savedTheme = themeCookie.value
      
      if (savedTheme && (savedTheme === 'light' || savedTheme === 'dark')) {
        finalTheme = savedTheme
      } else {
        // 如果 cookie 中没有，检查系统偏好
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
        finalTheme = prefersDark ? 'dark' : 'light'
        // 保存到 cookie
        themeCookie.value = finalTheme
      }
      
      theme.value = finalTheme
      applyTheme(finalTheme)
    }
  }
  initThemeFn = initTheme

  // 切换主题
  const toggleTheme = () => {
    const newTheme = theme.value === 'dark' ? 'light' : 'dark'
    theme.value = newTheme
    applyTheme(newTheme)
    
    // 保存到 cookie（客户端）
    if (process.client) {
      const themeCookie = useCookie<'light' | 'dark'>('theme', {
        maxAge: 60 * 60 * 24 * 365, // 1年
        path: '/',
        sameSite: 'lax'
      })
      themeCookie.value = newTheme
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

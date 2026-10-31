import type { SiteSettings } from '~/types/database'

type FetchLike = (url: string, opts?: any) => Promise<any>

const defaultSettings: SiteSettings = {
  site_name: '云笈',
  site_icon: '',
  bg_image: '',
  bg_color: '',
  bg_image_dark: '',
  bg_color_dark: ''
}

/** 后端返回的是「空间配置 + 全局兜底」的扁平字段，这里补齐缺省值 */
function normalizeSettings(data: Record<string, string>): SiteSettings {
  return {
    site_name: data.site_name || defaultSettings.site_name,
    site_icon: data.site_icon ?? '',
    bg_image: data.bg_image ?? '',
    bg_color: data.bg_color ?? '',
    bg_image_dark: data.bg_image_dark ?? '',
    bg_color_dark: data.bg_color_dark ?? ''
  }
}

export function useSiteSettings() {
  const settings = useState<SiteSettings>('siteSettings', () => ({ ...defaultSettings }))
  const isLoaded = useState<boolean>('siteSettingsLoaded', () => false)
  const { theme } = useTheme()

  // 根据当前主题获取生效的背景图片和叠加色
  const effectiveBgImage = computed(() =>
    theme.value === 'dark' ? settings.value.bg_image_dark
      : settings.value.bg_image
  )
  const effectiveBgColor = computed(() =>
    theme.value === 'dark' ? settings.value.bg_color_dark
      : settings.value.bg_color
  )

  // 通过 useHead 的 htmlAttrs 将 CSS 变量内联到 <html> 上（SSR 和客户端均生效）
  const bgStyle = computed(() => {
    const img = effectiveBgImage.value
    if (!img) return ''
    let style = `--page-bg-image: url("${img}");`
    const color = effectiveBgColor.value
    if (color) {
      style += `--page-bg-overlay: ${color};`
    } else if (theme.value === 'dark') {
      style += '--page-bg-overlay: rgba(0, 0, 0, 0.2);'
    } else {
      style += '--page-bg-overlay: rgba(255, 255, 255, 0.2);'
    }
    return style
  })

  useHead({
    htmlAttrs: {
      style: bgStyle
    }
  })

  /**
   * 从 API 加载当前空间的设置
   * - 必须整体覆盖：从有背景的空间切到无背景的空间时不能残留上一套配置
   * - SSR 需传入 useRequestFetch() 以携带 cookie / x-view-username
   */
  async function loadSiteSettings(fetchFn: FetchLike = $fetch, force = false) {
    if (isLoaded.value && !force) return
    try {
      const data = await fetchFn('/api/settings') as Record<string, string>
      settings.value = normalizeSettings(data)
      isLoaded.value = true
    } catch (error) {
      console.error('加载系统设置失败:', error)
    }
  }

  /**
   * 切换空间 / 登录状态变化后强制重新加载
   */
  async function reloadSiteSettings(fetchFn: FetchLike = $fetch) {
    isLoaded.value = false
    await loadSiteSettings(fetchFn, true)
  }

  /**
   * 更新当前空间的设置
   */
  async function updateSiteSettings(newSettings: Record<string, string>) {
    const result = await $fetch<Record<string, string>>('/api/settings', {
      method: 'PUT',
      body: newSettings
    })
    settings.value = normalizeSettings(result)
    return result
  }

  /**
   * 重置设置为默认值
   */
  function resetSiteSettings() {
    settings.value = { ...defaultSettings }
    isLoaded.value = false
  }

  return {
    settings,
    isLoaded,
    effectiveBgImage,
    effectiveBgColor,
    loadSiteSettings,
    reloadSiteSettings,
    updateSiteSettings,
    resetSiteSettings
  }
}

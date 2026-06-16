import type { SiteSettings } from '~/types/database'

const defaultSettings: SiteSettings = {
  site_name: '云笈',
  site_icon: '',
  bg_image: '',
  bg_color: '',
  bg_image_dark: '',
  bg_color_dark: ''
}

export function useSiteSettings() {
  const settings = useState<SiteSettings>('siteSettings', () => ({ ...defaultSettings }))
  const isLoaded = useState<boolean>('siteSettingsLoaded', () => false)
  const { theme } = useTheme()

  // 根据当前主题获取生效的背景图片和叠加色
  const effectiveBgImage = computed(() =>
    theme.value === 'dark' && settings.value.bg_image_dark
      ? settings.value.bg_image_dark
      : settings.value.bg_image
  )
  const effectiveBgColor = computed(() =>
    theme.value === 'dark' && settings.value.bg_color_dark
      ? settings.value.bg_color_dark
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
   * 从 API 加载系统设置
   */
  async function loadSiteSettings() {
    try {
      const data = await $fetch<Record<string, string>>('/api/settings')
      console.log('loadSiteSettings', data)
      if (data.site_name) settings.value.site_name = data.site_name
      if (data.site_icon !== undefined) settings.value.site_icon = data.site_icon
      if (data.bg_image !== undefined) settings.value.bg_image = data.bg_image
      if (data.bg_color !== undefined) settings.value.bg_color = data.bg_color
      if (data.bg_image_dark !== undefined) settings.value.bg_image_dark = data.bg_image_dark
      if (data.bg_color_dark !== undefined) settings.value.bg_color_dark = data.bg_color_dark
      isLoaded.value = true
    } catch (error) {
      console.error('加载系统设置失败:', error)
    }
  }

  /**
   * 更新系统设置
   */
  async function updateSiteSettings(newSettings: Record<string, string>) {
    const result = await $fetch<Record<string, string>>('/api/settings', {
      method: 'PUT',
      body: newSettings
    })
    if (result.site_name !== undefined) settings.value.site_name = result.site_name
    if (result.site_icon !== undefined) settings.value.site_icon = result.site_icon
    if (result.bg_image !== undefined) settings.value.bg_image = result.bg_image
    if (result.bg_color !== undefined) settings.value.bg_color = result.bg_color
    if (result.bg_image_dark !== undefined) settings.value.bg_image_dark = result.bg_image_dark
    if (result.bg_color_dark !== undefined) settings.value.bg_color_dark = result.bg_color_dark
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
    updateSiteSettings,
    resetSiteSettings
  }
}

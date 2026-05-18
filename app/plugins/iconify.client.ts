import { addAPIProvider } from '@iconify/vue'
import { useIconifyApi } from '~/composables/useIconifyApi'

/**
 * Iconify API 配置插件
 * 在应用启动时一次性配置 Iconify API 地址
 */
export default defineNuxtPlugin(() => {
  const { iconifyApiUrl } = useIconifyApi()
  
  // 配置 Iconify API 提供者（只需调用一次）
  addAPIProvider('', {
    resources: [iconifyApiUrl.value]
  })
  
  console.log('[Iconify] API 已配置:', iconifyApiUrl.value)
})

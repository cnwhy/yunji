import { computed } from 'vue'
import { useRuntimeConfig } from '#app'

/**
 * Iconify API 配置 Composable
 * 根据运行时配置计算 Iconify API 的基础 URL
 */
export function useIconifyApi() {
  const config = useRuntimeConfig()
  
  // 计算 Iconify API 基础 URL
  const iconifyApiUrl = computed(() => {
    // 如果启用反代，使用本地代理路径
    if (config.public.useIconifyProxy) {
      return '/api/iconify-proxy'
    }
    // 否则使用自定义 API 地址或默认地址
    return config.public.iconifyApiUrl || 'https://api.iconify.design'
  })
  
  return {
    iconifyApiUrl
  }
}

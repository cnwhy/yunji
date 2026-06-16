/**
 * 系统设置中间件 - 在路由切换时从 API 加载系统设置到 useState
 * 使用 isLoaded 标记避免重复加载（客户端路由切换时保持数据）
 */
export default defineNuxtRouteMiddleware(async () => {
  const { loadSiteSettings, isLoaded } = useSiteSettings()
  if (!isLoaded.value) {
    await loadSiteSettings()
  }
})

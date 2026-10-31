type FetchLike = (url: string, opts?: any) => Promise<any>

/**
 * 系统设置中间件 - 加载「当前浏览空间」的站点名称与背景
 *
 * 设置跟随空间而非登录人：
 * - SSR 必须用 useRequestFetch 携带 cookie，否则永远拿到默认空间配置
 * - /u/<username> 的内部请求路径是 /api/settings，服务端无法从路径判断空间，
 *   需与 layout 一致透传 x-view-username
 * - 使用 isLoaded 避免客户端路由切换时重复加载；切换空间时由 store 主动 reload
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const { loadSiteSettings, isLoaded } = useSiteSettings()
  if (isLoaded.value) return

  let fetchFn: FetchLike = $fetch
  if (import.meta.server) {
    const base = useRequestFetch()
    const username = to.params.username as string | undefined
    fetchFn = username
      ? (url, opts = {}) => base(url, {
          ...opts,
          headers: { ...(opts.headers || {}), 'x-view-username': String(username) }
        })
      : base
  }

  await loadSiteSettings(fetchFn)
})

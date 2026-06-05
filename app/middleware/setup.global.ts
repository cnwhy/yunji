/**
 * 初始化引导中间件 - 检测系统是否需要初始化
 * - 未初始化 → 跳转到 /setup
 * - 已初始化但访问 /setup → 跳转到首页
 */
export default defineNuxtRouteMiddleware(async (to) => {
    const systemStatus = useState<{ needsSetup: boolean } | null>('systemStatus', () => null)
    // try {
    if (systemStatus.value === null || systemStatus.value.needsSetup) {
        systemStatus.value = await $fetch<{ needsSetup: boolean }>('/api/setup/status')
    }

    const res = systemStatus.value

    // 系统未初始化，跳转到引导页
    if (res.needsSetup && to.path !== '/setup') {
        return navigateTo('/setup')
    }

    // 在引导页但系统已初始化，跳转首页
    if (to.path === '/setup' && !res.needsSetup) {
        return navigateTo('/')
    }
    // } catch (e) {
    //     console.error('[Setup Middleware] 检查初始化状态失败:', e)
    // }
})

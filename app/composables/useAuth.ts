import { useAppStore } from '~/stores/app'

// 保持全局状态以实现防重复登录窗口
const loginPromise = ref<Promise<void> | null>(null)

export const useAuth = () => {
    const appStore = useAppStore()

    async function openLoginModal() {
        if (loginPromise.value) {
            return loginPromise.value
        } else {
            return loginPromise.value = new Promise((resolve, reject) => {
                // 设置登录成功后的回调
                appStore.openLoginModal(async (error) => {
                    // 登录成功后，清除登录 promise
                    loginPromise.value = null
                    if (error) {
                        reject(error)
                    } else {
                        resolve()
                    }
                })
            })
        }
    }

    /**
     * 自动处理接口401问题
     * @param run 需要认证的操作
     * @returns 操作结果或登录成功后的操作回调结果
     */
    const runAutoLogin = async (run: () => Promise<any>): Promise<any> => {
        try {
            return await run()
        } catch (error: any) {
            // 检查是否为认证错误（兼容不同的错误格式）
            if (error?.statusCode === 401 || error?.code === 401 || error?.status === 401) {
                return openLoginModal().then(() => {
                    return runAutoLogin(run)
                })
            } else {
                // 非认证错误，直接抛出
                throw error
            }
        }
    }

    /**
     * 自动打开登录模态框
     * @param callback 登录成功后的回调
     */
    const autoOpenLogin = async (callback?: () => Promise<void>) => {
        if (isAuthenticated.value) return;
        return openLoginModal().then(() => callback?.());
    }

    /**
     * 检查用户是否已登录
     */
    const isAuthenticated = computed(() => {
        return !!(appStore.currentUser && appStore.currentUser.isLoggedIn)
    })

    /**
     * 可以显示数据
     * @description 是否有用户信息
     */
    const canDisplayData = computed(() => {
        return appStore.currentUser && appStore.currentUser.id
    })

    /**
     * 获取当前用户信息
     */
    const currentUser = computed(() => appStore.currentUser)

    return {
        runAutoLogin,
        autoOpenLogin,
        isAuthenticated,
        canDisplayData,
        currentUser
    }
}
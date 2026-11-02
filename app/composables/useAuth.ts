import { useAppStore } from '~/stores/app'
import { useToast } from '~/composables/useToast'

// 保持全局状态以实现防重复登录窗口
const loginPromise = ref<Promise<void> | null>(null)

export const useAuth = () => {
    const appStore = useAppStore()
    const { showToast } = useToast()
    const { t } = useI18n()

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
        if (hasSession.value) return;
        return openLoginModal().then(() => callback?.());
    }

    /**
     * 是否拥有登录会话（真实登录身份）
     * 注意：与「当前浏览身份」解耦——查看公开空间时仍为 true
     */
    const hasSession = computed(() => {
        return !!appStore.sessionUser
    })

    /**
     * 是否正处于「已登录但浏览公开空间」状态（只读）
     */
    const isViewingAsPublic = computed(() => {
        return appStore.isViewingAsPublic
    })

    /**
     * 检查用户是否可进行写/管理操作（已登录且未处于公开浏览模式）
     */
    const isAuthenticated = computed(() => {
        return hasSession.value && !appStore.isViewingAsPublic
    })

    /**
     * 可以显示数据
     * @description 是否有用户信息
     */
    const canDisplayData = computed(() => {
        return !!(appStore.currentUser && appStore.currentUser.id)
    })

    /**
     * 编辑权限守卫：浏览他人公开空间时提示不可编辑
     * @returns 是否允许继续编辑
     */
    const ensureEditable = (): boolean => {
        if (appStore.isViewingAsPublic) {
            showToast(t('errors.browsingPublicCannotEdit'), true)
            return false
        }
        return true
    }

    /**
     * 获取当前用户信息（当前浏览身份）
     */
    const currentUser = computed(() => appStore.currentUser)

    return {
        runAutoLogin,
        autoOpenLogin,
        hasSession,
        isAuthenticated,
        isViewingAsPublic,
        ensureEditable,
        canDisplayData,
        currentUser
    }
}
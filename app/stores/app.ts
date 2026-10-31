import { defineStore } from 'pinia'
import type { Category, Environment, Site, User } from '~/types/database'
import { DataService } from '~/services/dataService'
import { AuthService } from '~/services/authService'
import { useSiteSettings } from '~/composables/useSiteSettings'
import { useRequestFetch } from '#app'

export const useAppStore = defineStore('app', {
  state: () => ({
    sites: [] as Site[],
    categories: [] as Category[],
    environments: [] as Environment[],
    currentEnvId: null as string | null,
    isLoading: false,
    isInitialLoad: true, // 标记是否为首次加载
    currentUser: null as User | null,
    sessionUser: null as User | null, // 真实登录身份（与当前浏览身份解耦）
    isViewingAsPublic: false, // 已登录但正在浏览某个公开空间
    showLoginModal: false, // 控制登录模态框显示
    loginCallback: null as ((error?: any) => void | Promise<void>) | null, // 登录成功后的回调
    publicUsers: [] as Array<{ id: string; username: string; is_default: number; site_name?: string | null }>, // 公开用户列表
  }),

  getters: {
    // 获取当前环境的网站
    currentSites: (state) => {
      return state.sites
    },

    // 可切换浏览的公开用户（排除当前登录用户自己，避免重复项）
    switchablePublicUsers: (state) => {
      return state.publicUsers.filter(u => u.id !== state.sessionUser?.id)
    },

    // 按分类分组的网站
    sitesByCategory: (state) => {
      const grouped: Record<string, Site[]> = {}
      
      state.sites.forEach(site => {
        const catId = state.categories.some(c => c.id === site.category_id)
          ? site.category_id || '__uncategorized__'
          : '__uncategorized__'
        
        if (!grouped[catId]) grouped[catId] = []
        grouped[catId].push(site)
      })
      
      return grouped
    }
  },

  actions: {
    /**
     * 加载所有数据
     */
    async loadData(fetchFn?: any) {
      // 只在首次加载时显示加载状态
      if (this.isInitialLoad) {
        this.isLoading = true
      }
      
      try {
        // SSR 阶段使用 useRequestFetch 以确保 Cookie 正确传递
        // const fetchFn = import.meta.server ? useRequestFetch() : $fetch
        const dataService = new DataService(fetchFn)
        const data = await dataService.loadAllData()
        this.categories = data.categories
        this.environments = data.environments
        this.sites = data.sites
        
        // 先尝试从本地存储恢复环境ID
        this.initCurrentEnv()
        
        // 如果没有保存的环境ID或保存的环境ID不存在，则设置默认环境
        if (!this.currentEnvId || !this.environments.some(e => e.id === this.currentEnvId)) {
          const firstEnv = this.environments[0]
          if (firstEnv) {
            this.currentEnvId = firstEnv.id
            // 保存到本地存储
            if (import.meta.client) {
              localStorage.setItem('currentEnvId', firstEnv.id)
            }
          }
        }
        
        // 首次加载完成后，标记为非首次加载
        this.isInitialLoad = false
      } finally {
        this.isLoading = false
      }
    },

    /**
     * 刷新数据
     */
    async refreshData() {
      await this.loadData()
    },

    /**
     * 设置当前环境
     */
    setCurrentEnv(envId: string) {
      this.currentEnvId = envId
      
      // 保存到本地存储
      if (import.meta.client) {
        localStorage.setItem('currentEnvId', envId)
      }
    },

    /**
     * 初始化当前环境（从本地存储恢复）
     */
    initCurrentEnv() {
      if (import.meta.client) {
        const savedEnvId = localStorage.getItem('currentEnvId')
        if (savedEnvId) {
          this.currentEnvId = savedEnvId
        }
      }
    },

    /**
     * 用户登录
     */
    async login(username: string, password: string, keepLoggedIn: boolean = false) {
      const authService = new AuthService()
      const res = await authService.login(username, password, keepLoggedIn)
      
      this.currentUser = res.user
      // 登录后加载数据（同时会更新 sessionUser / isViewingAsPublic）
      await this.checkAuth()
      // 登录后进入自己的空间，设置也需跟随切换
      await useSiteSettings().reloadSiteSettings()
    },

    /**
     * 用户注销
     */
    async logout() {
      const authService = new AuthService()
      await authService.logout()
      // 清空所有状态
      this.currentUser = null
      this.sessionUser = null
      this.isViewingAsPublic = false
      this.sites = []
      this.categories = []
      this.environments = []
      this.currentEnvId = null
      this.isLoading = false
      this.isInitialLoad = true
      this.showLoginModal = false
      this.loginCallback = null
      await this.checkAuth();
      // 退出登录后重新获取公开用户列表
      await this.fetchPublicUsers()
      // 回到匿名默认公开空间，设置跟随切换
      await useSiteSettings().reloadSiteSettings()
    },

    /**
     * 检查当前会话状态
     */
    async checkAuth(fetchFn?: any) {
      try {
        const authService = new AuthService(fetchFn)
        const res = await authService.getCurrentUser()
        this.currentUser = res.user
        this.sessionUser = res.sessionUser || null
        this.isViewingAsPublic = !!res.isViewingAsPublic
        // 只要有用户（已登录或公开用户），就加载数据和设置
        if (this.currentUser) {
          await this.loadData(fetchFn)
        }
      } catch (e: any) {
        // 未登录或会话过期，不加载数据
        this.currentUser = null
        this.sessionUser = null
        this.isViewingAsPublic = false
        console.log('[Auth] 未登录，等待用户手动登录')
      }
    },

    /**
     * 获取公开用户列表
     */
    async fetchPublicUsers() {
      try {
        type PublicUser = { id: string; username: string; is_default: number; site_name?: string | null }
        const res = await $fetch<{ users: PublicUser[] }>('/api/users/public')
        this.publicUsers = res.users || []
      } catch (error) {
        console.error('获取公开用户列表失败:', error)
        this.publicUsers = []
      }
    },

    /**
     * 切换公开用户（写入 cookie，浏览他人公开空间）
     */
    async switchPublicUser(userId: string) {
      if (!import.meta.client) return
      // 用户 ID 可能包含中文等非 ASCII 字符，必须进行 URL 编码，否则服务端解码后无法匹配
      const d = new Date()
      d.setTime(d.getTime() + (30 * 24 * 60 * 60 * 1000))
      document.cookie = `public_user_id=${encodeURIComponent(userId)}; expires=${d.toUTCString()}; path=/`
      await this.checkAuth()
      // 站点名称 / 背景跟随当前空间切换
      await useSiteSettings().reloadSiteSettings()
    },

    /**
     * 按用户名切换公开空间（供 /u/<username> 页面使用）
     */
    async switchPublicUserByName(username: string) {
      if (!import.meta.client) return
      // 已经在该空间则不重复请求
      if (this.currentUser?.username === username) return
      let target = this.publicUsers.find(u => u.username === username)
      if (!target) {
        await this.fetchPublicUsers()
        target = this.publicUsers.find(u => u.username === username)
      }
      if (target) return this.switchPublicUser(target.id)
    },

    /**
     * 返回自己的账号（清除公开空间选择）
     */
    async switchToSelf() {
      if (!import.meta.client) return
      document.cookie = 'public_user_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
      await this.checkAuth()
      // 站点名称 / 背景跟随回到自己的空间
      await useSiteSettings().reloadSiteSettings()
    },

    /**
     * 打开登录模态框
     */
    openLoginModal(callback?: (error: any) => void | Promise<void>) {
      this.loginCallback = callback || null
      this.showLoginModal = true
    },

    /**
     * 关闭登录模态框
     */
    closeLoginModal(status: 'success' | 'cancel' = 'cancel') {
      this.showLoginModal = false
      if(this.loginCallback) {
        this.loginCallback(status == 'success'? undefined: 'cancel')
        this.loginCallback = null
      }
    }
  }
})

import { defineStore } from 'pinia'
import type { Category, Environment, Site, User, SiteSettings } from '~/types/database'
import { DataService } from '~/services/dataService'
import { AuthService } from '~/services/authService'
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
    showLoginModal: false, // 控制登录模态框显示
    loginCallback: null as ((error?: any) => void | Promise<void>) | null, // 登录成功后的回调
    publicUsers: [] as Array<{ id: string; username: string; is_default: number }>, // 公开用户列表
    siteSettings: {
      site_name: '云笈',
      site_icon: '',
      bg_image: '',
      bg_color: ''
    } as SiteSettings
  }),

  getters: {
    // 获取当前环境的网站
    currentSites: (state) => {
      return state.sites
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
      // 登录后加载数据
      await this.checkAuth()
    },

    /**
     * 用户注销
     */
    async logout() {
      const authService = new AuthService()
      await authService.logout()
      // 清空所有状态
      this.currentUser = null
      this.sites = []
      this.categories = []
      this.environments = []
      this.currentEnvId = null
      this.siteSettings = {
        site_name: '云笈',
        site_icon: '',
        bg_image: '',
        bg_color: ''
      }
      this.isLoading = false
      this.isInitialLoad = true
      this.showLoginModal = false
      this.loginCallback = null
      await this.checkAuth();
      // 退出登录后重新获取公开用户列表
      await this.fetchPublicUsers()
    },

    /**
     * 检查当前会话状态
     */
    async checkAuth(fetchFn?: any) {
      try {
        const authService = new AuthService(fetchFn)
        const res = await authService.getCurrentUser()
        this.currentUser = res.user
        // 只要有用户（已登录或公开用户），就加载数据和设置
        if (this.currentUser) {
          await this.loadData(fetchFn)
          await this.loadSettings()
        }
      } catch (e: any) {
        // 未登录或会话过期，不加载数据
        this.currentUser = null
        console.log('[Auth] 未登录，等待用户手动登录')
      }
    },

    /**
     * 加载系统设置
     */
    async loadSettings() {
      try {
        const settings = await $fetch<Record<string, string>>('/api/settings')
        if (settings.site_name) this.siteSettings.site_name = settings.site_name
        if (settings.site_icon !== undefined) this.siteSettings.site_icon = settings.site_icon
        if (settings.bg_image !== undefined) this.siteSettings.bg_image = settings.bg_image
        if (settings.bg_color !== undefined) this.siteSettings.bg_color = settings.bg_color
      } catch (error) {
        console.error('加载系统设置失败:', error)
      }
    },

    /**
     * 更新系统设置
     */
    async updateSettings(settings: Record<string, string>) {
      try {
        const result = await $fetch<Record<string, string>>('/api/settings', {
          method: 'PUT',
          body: settings
        })
        if (result.site_name !== undefined) this.siteSettings.site_name = result.site_name
        if (result.site_icon !== undefined) this.siteSettings.site_icon = result.site_icon
        if (result.bg_image !== undefined) this.siteSettings.bg_image = result.bg_image
        if (result.bg_color !== undefined) this.siteSettings.bg_color = result.bg_color
        return result
      } catch (error) {
        console.error('更新系统设置失败:', error)
        throw error
      }
    },

    /**
     * 获取公开用户列表
     */
    async fetchPublicUsers() {
      try {
        type PublicUser = { id: string; username: string; is_default: number }
        const res = await $fetch<{ users: PublicUser[] }>('/api/users/public')
        this.publicUsers = res.users || []
      } catch (error) {
        console.error('获取公开用户列表失败:', error)
        this.publicUsers = []
      }
    },

    /**
     * 切换公开用户
     */
    switchPublicUser(userId: string) {
      if (import.meta.client) {
        // 设置 cookie (有效期 30 天)
        const d = new Date()
        d.setTime(d.getTime() + (30 * 24 * 60 * 60 * 1000))
        document.cookie = `public_user_id=${userId}; expires=${d.toUTCString()}; path=/`
        
        // 刷新认证状态
        return this.checkAuth()
      }
      return Promise.resolve()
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

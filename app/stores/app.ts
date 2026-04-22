import { defineStore } from 'pinia'
import type { Category, Environment, Site } from '~/types/database'
import { DataService } from '~/services/dataService'

export const useAppStore = defineStore('app', {
  state: () => ({
    sites: [] as Site[],
    categories: [] as Category[],
    environments: [] as Environment[],
    currentEnvId: null as string | null,
    isLoading: false,
    isInitialLoad: true // 标记是否为首次加载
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
    async loadData() {
      // 只在首次加载时显示加载状态
      if (this.isInitialLoad) {
        this.isLoading = true
      }
      
      try {
        const dataService = new DataService()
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
            if (process.client) {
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
      if (process.client) {
        localStorage.setItem('currentEnvId', envId)
      }
    },

    /**
     * 初始化当前环境（从本地存储恢复）
     */
    initCurrentEnv() {
      if (process.client) {
        const savedEnvId = localStorage.getItem('currentEnvId')
        if (savedEnvId) {
          this.currentEnvId = savedEnvId
        }
      }
    }
  }
})

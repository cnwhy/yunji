import type { Category, Environment, Site, BackupData } from '~/types/database'

const DRAG_SORT_STEP = 100

export class DataService {
  /**
   * 加载分类数据
   */
  async loadCategories(): Promise<Category[]> {
    const data = await $fetch<Category[]>('/api/categories')
    return data
  }

  /**
   * 加载环境数据
   */
  async loadEnvironments(): Promise<Environment[]> {
    const data = await $fetch<Environment[]>('/api/environments')
    return data
  }

  /**
   * 加载网站数据（包含关联的URL）
   */
  async loadSites(): Promise<Site[]> {
    const data = await $fetch<Site[]>('/api/sites')
    return data
  }

  /**
   * 批量加载所有数据
   */
  async loadAllData() {
    const [categories, environments, sites] = await Promise.all([
      this.loadCategories(),
      this.loadEnvironments(),
      this.loadSites()
    ])
    return { categories, environments, sites }
  }

  /**
   * 保存网站（新增或更新）
   */
  async saveSite(
    siteId: string | null,
    siteData: { name: string; categoryId: string | null; icon: string | null },
    urls: { environment_id: string; url: string }[]
  ): Promise<string | null> {
    const { name, categoryId, icon } = siteData

    // 验证输入
    if (!name || !name.trim()) {
      throw new Error('网站名称不能为空')
    }

    // 验证 URL 格式
    const validUrls = urls.filter(u => u.url && this.isValidUrl(u.url))
    if (urls.length > 0 && validUrls.length === 0) {
      throw new Error('请输入有效的 URL 地址')
    }

    const payload = {
      name: name.trim(),
      categoryId: categoryId || null,
      icon: icon || '',
      urls: validUrls
    }

    if (siteId) {
      // 更新现有网站
      await $fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        body: payload
      })
      return siteId
    } else {
      // 新增网站
      const result = await $fetch<{ id: string }>('/api/sites', {
        method: 'POST',
        body: payload
      })
      return result.id
    }
  }

  /**
   * 删除网站及其关联的URL
   */
  async deleteSite(id: string): Promise<void> {
    await $fetch(`/api/sites/${id}`, {
      method: 'DELETE'
    })
  }

  /**
   * 批量更新排序
   */
  async batchUpdateSortOrder(table: string, items: { id: string }[]): Promise<void> {
    await $fetch('/api/sort-order', {
      method: 'POST',
      body: { table, items }
    })
  }

  /**
   * 导出数据
   */
  async exportData(): Promise<BackupData> {
    const data = await $fetch<BackupData>('/api/export')
    return data
  }

  /**
   * 导入数据
   */
  async importData(data: BackupData): Promise<void> {
    await $fetch('/api/import', {
      method: 'POST',
      body: data
    })
  }

  /**
   * 重命名分类或环境
   */
  async renameItem(type: 'category' | 'env', id: string, newName: string): Promise<void> {
    await $fetch(`/api/${type === 'category' ? 'categories' : 'environments'}/${id}`, {
      method: 'PUT',
      body: { name: newName }
    })
  }

  /**
   * 更新环境（名称和颜色）
   */
  async updateEnvironment(id: string, name: string, color: string): Promise<void> {
    await $fetch(`/api/environments/${id}`, {
      method: 'PUT',
      body: { name, color }
    })
  }

  /**
   * 创建新项目（分类或环境）
   */
  async createItem(type: 'category' | 'env', name: string, sortOrder: number, color?: string): Promise<void> {
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6']
    
    await $fetch(`/api/${type === 'category' ? 'categories' : 'environments'}`, {
      method: 'POST',
      body: {
        name: name.trim(),
        sort_order: sortOrder,
        ...(type === 'env' && { color: color || colors[Math.floor(Math.random() * colors.length)] })
      }
    })
  }

  /**
   * 删除项目（分类或环境）
   */
  async deleteItem(type: 'category' | 'env', id: string): Promise<void> {
    await $fetch(`/api/${type === 'category' ? 'categories' : 'environments'}/${id}`, {
      method: 'DELETE'
    })
  }

  /**
   * URL 验证
   */
  private isValidUrl(string: string): boolean {
    try {
      new URL(string)
      return true
    } catch (_) {
      return false
    }
  }

  /**
   * 移动站点到不同分类并更新排序
   */
  async moveSiteToCategory(
    siteId: string,
    targetCategoryId: string | null,
    targetSortOrder: number
  ): Promise<void> {
    await $fetch(`/api/sites/${siteId}/move`, {
      method: 'POST',
      body: {
        category_id: targetCategoryId || null,
        sort_order: targetSortOrder
      }
    })
  }
}

/**
 * 数据导入导出 Composable
 */
import type { Site, Category, Environment } from '~/types/database'
import { DataService } from '~/services/dataService'

export interface ExportData {
  version: string
  exportDate: string
  categories: Category[]
  environments: Environment[]
  sites: (Site & { urls: { environment_id: string; url: string }[] })[]
}

export const useDataExport = () => {
  const appStore = useAppStore()
  const { showToast } = useToast()

  // 导出数据
  async function exportData(): Promise<void> {
    try {
      const dataService = new DataService()
      
      // 获取所有数据
      const categories = await dataService.getAllCategories()
      const environments = await dataService.getAllEnvironments()
      const sites = await dataService.getAllSitesWithUrls()

      // 构建导出数据
      const exportData: ExportData = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        categories,
        environments,
        sites
      }

      // 转换为 JSON
      const jsonStr = JSON.stringify(exportData, null, 2)
      
      // 创建下载链接
      const blob = new Blob([jsonStr], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const dateStr = new Date().toISOString().split('T')[0]
      
      link.href = url
      link.download = `links-backup-${dateStr}.json`
      link.click()
      
      // 清理
      URL.revokeObjectURL(url)
      
      showToast('导出成功')
    } catch (err: any) {
      console.error('导出失败:', err)
      showToast(err.message || '导出失败', true)
    }
  }

  // 导入数据
  async function importData(file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      
      reader.onload = async (e) => {
        try {
          const content = e.target?.result as string
          if (!content) {
            throw new Error('文件内容为空')
          }

          // 解析 JSON
          const importData: ExportData = JSON.parse(content)
          
          // 验证数据格式
          if (!importData.version || !importData.categories || !importData.environments || !importData.sites) {
            throw new Error('无效的数据格式')
          }

          // 确认导入
          if (!confirm(`确定要导入数据吗？这将覆盖现有数据。\n\n包含：\n- ${importData.categories.length} 个分类\n- ${importData.environments.length} 个环境\n- ${importData.sites.length} 个网站`)) {
            resolve()
            return
          }

          const dataService = new DataService()

          // 清空现有数据（按依赖顺序）
          await dataService.clearAllData()

          // 导入分类（保留原有ID）
          for (const category of importData.categories) {
            const supabase = dataService.getSupabaseClient()
            await supabase.from('categories').insert({
              id: category.id,
              name: category.name,
              sort_order: category.sort_order
            })
          }

          // 导入环境（保留原有ID）
          for (const env of importData.environments) {
            const supabase = dataService.getSupabaseClient()
            await supabase.from('environments').insert({
              id: env.id,
              name: env.name,
              color: env.color,
              sort_order: env.sort_order
            })
          }

          // 导入网站（保留原有ID和URL）
          for (const site of importData.sites) {
            const supabase = dataService.getSupabaseClient()
            
            // 插入网站
            await supabase.from('sites').insert({
              id: site.id,
              name: site.name,
              category_id: site.category_id,
              icon: site.icon,
              sort_order: site.sort_order
            })
            
            // 插入URL关联
            if (site.urls && site.urls.length > 0) {
              await supabase.from('site_urls').insert(
                site.urls.map(u => ({
                  site_id: site.id,
                  environment_id: u.environment_id,
                  url: u.url
                }))
              )
            }
          }

          // 刷新数据
          await appStore.refreshData()

          showToast(`成功导入 ${importData.sites.length} 个网站`)
          resolve()
        } catch (err: any) {
          console.error('导入失败:', err)
          showToast(err.message || '导入失败', true)
          reject(err)
        }
      }

      reader.onerror = () => {
        showToast('读取文件失败', true)
        reject(new Error('读取文件失败'))
      }

      reader.readAsText(file)
    })
  }

  return {
    exportData,
    importData
  }
}

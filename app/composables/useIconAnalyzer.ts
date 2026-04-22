/**
 * 自动分析网站图标
 */
export const useIconAnalyzer = () => {
  /**
   * 分析 URL 并获取图标地址
   * @param url 网站 URL
   * @returns 图标地址，如果失败返回 null
   */
  const analyzeIcon = async (url: string): Promise<string | null> => {
    try {
      const result = await $fetch<{ icon: string | null }>('/api/icon-analyzer', {
        method: 'POST',
        body: { url }
      })
      
      return result.icon
    } catch (error) {
      console.error('分析图标失败:', error)
      return null
    }
  }

  return {
    analyzeIcon
  }
}

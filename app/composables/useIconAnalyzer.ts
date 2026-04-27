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

  /**
   * 将图标 URL 转换为 data URL
   * @param iconUrl 图标 URL
   * @returns data URL，如果失败返回 null
   */
  const convertIconToDataUrl = async (iconUrl: string): Promise<string | null> => {
    try {
      const result = await $fetch<{ dataUrl: string; size: number; contentType: string }>('/api/icon-to-dataurl', {
        method: 'POST',
        body: { url: iconUrl }
      })
      
      console.log(`[Icon Converter] 转换成功，大小: ${(result.size / 1024).toFixed(2)} KB`)
      return result.dataUrl
    } catch (error) {
      console.error('转换图标为 data URL 失败:', error)
      return null
    }
  }

  return {
    analyzeIcon,
    convertIconToDataUrl
  }
}

<script setup lang="ts">
import { getFavicon } from '~/composables/useUtils'
import { useTheme } from '~/composables/useTheme'
import { useIconAnalyzer } from '~/composables/useIconAnalyzer'
import { watch, ref, computed } from 'vue'
import { Icon } from '@iconify/vue'

const props = defineProps<{
  siteName: string
  siteIcon?: string | null
  siteUrls?: Array<{ environment_id: string; url: string }>
}>()

// 获取当前主题
const themeStore = useTheme()
const theme = themeStore.theme

// 获取图标分析器
const { analyzeIcon } = useIconAnalyzer()

// 默认图标 SVG
const defaultIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E"

// 根据名称首字母生成 SVG 图标
const generateLetterIcon = (name: string, currentTheme: 'light' | 'dark'): string => {
  if (!name) return defaultIcon
  
  // 获取第一个字符（支持中文和英文）
  const firstChar = name.trim().charAt(0).toUpperCase()
  
  // 如果没有有效字符，返回默认图标
  if (!firstChar) return defaultIcon
  
  // 生成渐变色背景（基于字符的Unicode值）
  const charCode = firstChar.charCodeAt(0)
  const hue1 = (charCode * 137.508) % 360 // 黄金角度
  const hue2 = (hue1 + 60) % 360
  
  // 根据主题调整饱和度和亮度
  const isDark = currentTheme === 'dark'
  const saturation = isDark ? 65 : 70  // 暗色主题稍微降低饱和度
  const lightness1 = isDark ? 45 : 60  // 暗色主题更暗
  const lightness2 = isDark ? 35 : 50  // 暗色主题更暗
  
  // 创建 SVG data URI
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:hsl(${hue1}, ${saturation}%, ${lightness1}%)" />
          <stop offset="100%" style="stop-color:hsl(${hue2}, ${saturation}%, ${lightness2}%)" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="20" fill="url(#grad)" />
      <text 
        x="50" 
        y="50" 
        text-anchor="middle" 
        dominant-baseline="central" 
        font-size="50" 
        font-weight="bold" 
        fill="white"
        font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      >${firstChar}</text>
    </svg>
  `.trim()
  
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

// 解析 icon 字段，判断是否为 Iconify 格式
const parsedIcon = computed(() => {
  const icon = props.siteIcon
  
  if (!icon) {
    return { type: 'none', name: '', color: '', svgContent: '' }
  }
  
  // 如果是 data URL，检查是否是 SVG
  if (icon.startsWith('data:')) {
    // 检查是否是 SVG 格式
    if (icon.startsWith('data:image/svg+xml')) {
      // 提取 SVG 内容（去掉 data:image/svg+xml;base64, 或 data:image/svg+xml, 前缀）
      let svgContent = ''
      if (icon.includes('base64,')) {
        // base64 编码的 SVG
        const parts = icon.split('base64,')
        if (parts.length > 1 && parts[1]) {
          try {
            svgContent = atob(parts[1])
          } catch (e) {
            console.warn('[SiteIcon] Base64 SVG 解码失败:', e)
          }
        }
      } else {
        // URL 编码的 SVG
        const prefixEnd = icon.indexOf(',')
        if (prefixEnd !== -1) {
          svgContent = decodeURIComponent(icon.substring(prefixEnd + 1))
        }
      }
      
      if (svgContent) {
        return { type: 'svg', name: '', color: '', svgContent }
      }
    }
    // 其他格式的 data URL，当作普通图片
    return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
  }
  
  // 如果是 http URL，当作普通图片
  if (icon.startsWith('http')) {
    return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
  }
  
  // 尝试解析 Iconify 格式: iconName:color 或 iconName
  const parts = icon.split(':')
  if (parts.length >= 2) {
    // 检查是否是有效的 iconify 格式 (prefix:name 或 prefix:name:color)
    const potentialIconName = parts.slice(0, 2).join(':')
    const color = parts[2] || ''
    
    // 验证：如果有3个部分（带颜色），或者是常见的前缀，都认为是 Iconify 格式
    const commonPrefixes = ['mdi', 'fa', 'bi', 'ri', 'tabler', 'heroicons', 'carbon', 'ph', 'lucide', 'emojione', 'twemoji', 'noto']
    const prefix = parts[0]?.toLowerCase() || ''
    
    // 只要有 prefix:name 格式，且不是 URL，就认为是 Iconify
    if (parts.length === 3 || commonPrefixes.includes(prefix) || !icon.includes('/')) {
      return { type: 'iconify', name: potentialIconName, color, svgContent: '' }
    }
  }
  
  // 如果不是标准格式，当作普通 URL 处理
  return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
})

// 计算最终显示的图标 - 响应式，会根据主题变化而更新
const displayIcon = ref<string>('')
const notDefIcon = ref<boolean>(false);

const letterIcon = computed(() => {
  return generateLetterIcon(props.siteName, theme.value)
})


// 异步加载图标的函数
const loadIconAsync = async () => {
  
  // 如果是 Iconify 图标，不需要异步加载
  if (parsedIcon.value.type === 'iconify') {
    return
  }
  
  // 首先显示垫底图标
  if (props.siteIcon) {
    displayIcon.value = props.siteIcon
  } else {
    displayIcon.value = letterIcon.value
    notDefIcon.value = false
  }
  
  // 在内存中尝试可能的图标
  try {
    let iconToTry: string | null = null
    
    // 优先级1: 如果有自定义图标，直接使用
    if (props.siteIcon && parsedIcon.value.type === 'image') {
      iconToTry = props.siteIcon
    } 
    // 优先级2: 如果有 URLs，并发请求，取最快成功的那个
    else if (props.siteUrls && props.siteUrls.length > 0) {
      // 过滤出有值的 URL
      const validUrls = props.siteUrls.filter(item => item.url && item.url.trim())
      
      if (validUrls.length > 0) {
        // 创建竞态 Promise
        const racePromises = validUrls.map(({ environment_id, url }) => {
          return new Promise<{ icon: string; envId: string }>((resolve, reject) => {
            analyzeIcon(url.trim())
              .then(icon => {
                if (icon) {
                  resolve({ icon, envId: environment_id })
                } else {
                  reject(new Error(`${environment_id} 未找到图标`))
                }
              })
              .catch(error => {
                reject(error)
              })
          })
        })
        
        // 使用 Promise.any 获取第一个成功的结果
        try {
          const winner = await Promise.any(racePromises)
          iconToTry = winner.icon
          console.log(`[SiteIcon] 🏆 最快图标来自: ${winner.envId}`)
        } catch (error) {
          console.warn('[SiteIcon] 所有 URL 都未能获取图标')
        }
      }
    }
    
    // 如果有要尝试的图标，进行预加载测试
    if (iconToTry) {
      await testIconLoad(iconToTry)
      // 如果测试成功，更新显示图标
      displayIcon.value = iconToTry
      notDefIcon.value = true
    }
  } catch (error) {
    console.warn('图标加载失败，使用默认图标:', error)
    notDefIcon.value = false
    // 保持当前的垫底图标不变
  }
}

// 测试图标是否可以成功加载
const testIconLoad = (iconUrl: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('图标加载失败'))
    img.src = iconUrl
    
    // 设置超时，避免长时间等待
    setTimeout(() => reject(new Error('图标加载超时')), 5000)
  })
}

// 监听属性变化，重新加载图标
watch(
  [() => props.siteName, () => props.siteIcon, () => props.siteUrls, theme],
  ([newName, newIcon, newUrls, newTheme], [oldName, oldIcon, oldUrls, oldTheme]) => {
    // 只有当真正影响图标显示的值发生变化时才重新加载
    const nameChanged = newName !== oldName
    const iconChanged = newIcon !== oldIcon
    const themeChanged = newTheme !== oldTheme
    
    // 检查 URLs 是否真的变化了（比较内容和顺序）
    let urlsChanged = false
    if (newUrls && oldUrls) {
      // 长度不同肯定变化了
      if (newUrls.length !== oldUrls.length) {
        urlsChanged = true
      } else {
        // 逐个比较 URL 内容
        for (let i = 0; i < newUrls.length; i++) {
          const newUrl = newUrls[i]
          const oldUrl = oldUrls[i]
          if (newUrl && oldUrl && (newUrl.url !== oldUrl.url || 
              newUrl.environment_id !== oldUrl.environment_id)) {
            urlsChanged = true
            break
          }
        }
      }
    } else if (newUrls !== oldUrls) {
      // 一个有值一个没值
      urlsChanged = true
    }
    
    // 只有在真正需要时才重新加载图标
    if (iconChanged || urlsChanged) {
      loadIconAsync()
    } else if (!notDefIcon.value && (nameChanged || themeChanged)) {
      loadIconAsync()
    }
  },
  { immediate: true }
)
</script>

<template>
  <!-- Iconify 图标 -->
  <div 
    v-if="parsedIcon.type === 'iconify'"
    class="site-icon iconify-wrapper"
  >
    <Icon 
      :icon="parsedIcon.name" 
      width="100%" 
      height="100%" 
      :style="{ color: parsedIcon.color || undefined }"
    />
  </div>
  
  <!-- SVG Data URL - 直接嵌入 SVG -->
  <div 
    v-else-if="parsedIcon.type === 'svg'"
    class="site-icon svg-wrapper"
    v-html="parsedIcon.svgContent"
  />
  
  <!-- 普通图片 -->
  <img 
    v-else
    :src="displayIcon" 
    class="site-icon"
    alt="" 
    loading="lazy"
  >
</template>

<style scoped>
.site-icon {
  border-radius: 8px;
  background: var(--bg-input);
  padding: 4px;
  flex-shrink: 0;
  object-fit: contain;
  transition: all 0.3s ease;
}

.iconify-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  padding: 4px;
  flex-shrink: 0;
  transition: all 0.3s ease;
  width: 52px;
  height: 52px;
}

/* SVG 容器样式 */
.svg-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  padding: 4px;
  flex-shrink: 0;
  transition: all 0.3s ease;
  width: 52px;
  height: 52px;
}

/* SVG 内容自适应 */
.svg-wrapper :deep(svg) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* 紧凑模式下的 Iconify 图标容器 */
.sites-grid.compact .iconify-wrapper {
  width: 64px;
  height: 64px;
}

/* 紧凑模式下的 SVG 容器 */
.sites-grid.compact .svg-wrapper {
  width: 64px;
  height: 64px;
}
</style>

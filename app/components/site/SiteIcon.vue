<script setup lang="ts">
import { useTheme } from '~/composables/useTheme'
import { useIconAnalyzer } from '~/composables/useIconAnalyzer'
import { analyzeIconWithCache } from '~/composables/useBatchIconAnalyzer'
import { watch, ref, computed } from 'vue'
import { generateLetterIcon, transparentPixel } from '~/utils'
// import { getIcon } from '@iconify/vue';

const RequireBF = false

const props = withDefaults(defineProps<{
  siteName: string
  siteIcon?: string | null
  siteUrls?: Array<{ environment_id: string; url: string }>
  title?: string
  visible?: boolean
  /** 首屏卡片：图标仍由 SSR 直出，避免 hydration 期间整屏图标框空着 */
  eager?: boolean
}>(), {
  visible: true,
  eager: false
})

// 获取当前主题
const themeStore = useTheme()
const theme = themeStore.theme

// 获取图标分析器
const { analyzeIcon } = useIconAnalyzer()

// 解析 icon 字段，判断是否为 Iconify 格式
const parsedIcon = computed(() => {
  const icon = props.siteIcon

  if (!icon) {
    return { type: 'none', name: '', color: '', svgContent: '' }
  }

  // 如果是 http URL，当作普通图片
  if (/^(https?:)?\/\//.test(icon)) {
    return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
  }

  // 如果是 data URL 处理成普通图片
  if (icon.startsWith('data:image/')) {
    // 检查是否是 SVG 格式
    // if (icon.startsWith('data:image/svg+xml')) {
    //   // 提取 SVG 内容（去掉 data:image/svg+xml;base64, 或 data:image/svg+xml, 前缀）
    //   let svgContent = ''
    //   if (icon.includes('base64,')) {
    //     // base64 编码的 SVG
    //     const parts = icon.split('base64,')
    //     if (parts.length > 1 && parts[1]) {
    //       try {
    //         svgContent = atob(parts[1])
    //       } catch (e) {
    //         console.warn('[SiteIcon] Base64 SVG 解码失败:', e)
    //       }
    //     }
    //   } else {
    //     // URL 编码的 SVG
    //     const prefixEnd = icon.indexOf(',')
    //     if (prefixEnd !== -1) {
    //       svgContent = decodeURIComponent(icon.substring(prefixEnd + 1))
    //     }
    //   }

    //   if (svgContent) {
    //     // 使用 img 标签渲染 SVG data URI（防止 XSS）
    //     // 浏览器会阻断 <img> 中加载 SVG 的脚本执行
    //     return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
    //   }
    // }
    // 其他格式的 data URL，当作普通图片
    return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
  }

  // 尝试解析 Iconify 格式: iconName:color 或 iconName
  const parts = icon.split(':')
  if (parts.length === 2 || parts.length == 3) {
    // 检查是否是有效的 iconify 格式 (prefix:name 或 prefix:name:color)
    const potentialIconName = parts.slice(0, 2).join(':')
    const color = parts[2] || ''
    // 只要有 prefix:name 格式，且不是 URL，就认为是 Iconify
    if (/^[a-z,A-Z,\d\-]+\:[a-z,A-Z,\d\-]+$/.test(potentialIconName) && !icon.includes('/')) {
      return { type: 'iconify', name: potentialIconName, color, svgContent: '' }
    }
  }

  // 如果不是标准格式，当作普通 URL 处理
  return { type: 'image', url: icon, name: '', color: '', svgContent: '' }
})

const letterIcon = computed(() => generateLetterIcon(props.siteName, theme.value))
const errorIcon =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxZW0iIGhlaWdodD0iMWVtIiB2aWV3Qm94PSIwIDAgNDggNDgiPjxnIGZpbGw9Im5vbmUiPjxwYXRoIGZpbGw9IiNjM2M0YzciIGQ9Ik00NCAyMy45OTRhMiAyIDAgMCAwLTQgMHptLTIwLTE2YTIgMiAwIDEgMCAwLTR6bTE1IDMySDl2NGgzMHptLTMxLTF2LTMwSDR2MzB6bTMyLTE1djE1aDR2LTE1em0tMzEtMTZoMTV2LTRIOXptMCAzMmExIDEgMCAwIDEtMS0xSDRhNSA1IDAgMCAwIDUgNXptMzAgNGE1IDUgMCAwIDAgNS01aC00YTEgMSAwIDAgMS0xIDF6bS0zMS0zNWExIDEgMCAwIDEgMS0xdi00YTUgNSAwIDAgMC01IDV6Ii8+PHBhdGggc3Ryb2tlPSIjYzNjNGM3IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iNCIgZD0ibTYgMzVsMTAuNjkzLTkuODAyYTIgMiAwIDAgMSAyLjY1My0uMDQ0TDMyIDM2bS00LTVsNC43NzMtNC43NzNhMiAyIDAgMCAxIDIuNjE1LS4xODZMNDIgMzFNMzMgN2w4IDhtMC04bC04IDgiLz48L2c+PC9zdmc+'

// const errorIcon = `data:image/svg+xml,` + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 48 48">
// ${getIcon('icon-park-outline:error-picture')?.body}
// </svg>`.trim());

// 计算最终显示的图标 - 响应式，会根据主题变化而更新
// 初值故意留空：站点数据（含 icon 的 data URL）已经随 SSR payload 序列化一份，
// 若这里再让 <img src> 直出同一张图，同一份字节会在 HTML 与 payload 里各传一遍
// （240 站点实测多传 305 KB）。改为占位像素 + hydration 后由 loadIconAsync 填回。
// 首屏（eager）卡片例外：它们的图标随 HTML 直出，首屏不会出现空白图标框。
const displayIcon = ref<string>(props.eager ? props.siteIcon || '' : '')
const notDefIcon = ref<boolean>(!!props.siteIcon)

// 异步加载图标的函数
const loadIconAsync = async () => {
  // 卡片未进入视口前不加载（懒加载）
  if (!props.visible) {
    return
  }

  // 如果是 Iconify 图标，不需要异步加载
  if (parsedIcon.value.type === 'iconify') {
    return
  }

  // // 首先显示垫底图标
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
    // 优先级2: 如果有 URLs，并发请求，取最快成功的那个，且仅在客户端
    else if (props.siteUrls && props.siteUrls.length > 0 && import.meta.client) {
      // 过滤出有值的 URL
      const validUrls = props.siteUrls.filter((item) => item.url && item.url.trim())

      if (validUrls.length > 0) {
        // 并发获取
        if (RequireBF) {
          // 创建竞态 Promise
          const racePromises = validUrls.map(({ environment_id, url }) => {
            return new Promise<{ icon: string; envId: string }>((resolve, reject) => {
              analyzeIcon(url.trim())
                .then((icon) => {
                  if (icon) {
                    resolve({ icon, envId: environment_id })
                  } else {
                    reject(new Error(`${environment_id} 未找到图标`))
                  }
                })
                .catch((error) => {
                  reject(error)
                })
            })
          })
          // 使用 Promise.any 获取第一个成功的结果
          try {
            const winner = await Promise.any(racePromises)
            iconToTry = winner.icon
            // console.log(`[SiteIcon] 🏆 最快图标来自: ${winner.envId}`)
          } catch (error) {
            // console.warn('[SiteIcon] 所有 URL 都未能获取图标')
          }
        } else {
          for (let i = 0; i < validUrls.length; i++) {
            try {
              const { url } = validUrls[i]!
              const _icon = await analyzeIconWithCache(url.trim())
              if (_icon) {
                await testIconLoad(_icon)
                await nextTick()
                displayIcon.value = _icon
                notDefIcon.value = true
                return
              }
            } catch (e) {
              continue
            }
          }
        }
      }
    }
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
    // 不发送 Referer，绕开目标站点对图片直链的防盗链校验
    img.referrerPolicy = 'no-referrer'
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('图标加载失败'))
    img.fetchPriority = 'high'
    img.src = iconUrl

    // 设置超时，避免长时间等待
    // setTimeout(() => reject(new Error("图标加载超时")), 10000); // 请求太多时会导致因等待超时的问正则，暂时去掉
  })
}
const _mark = ref(0)
onMounted(() => {
  loadIconAsync()
  // _mark.value = 1;
})

// 首次进入视口后再开始加载图标
watch(
  () => props.visible,
  (visible) => {
    if (visible) loadIconAsync()
  }
)
// 监听属性变化，重新加载图标
watch(
  [() => props.siteName, () => props.siteIcon, () => props.siteUrls, theme, _mark],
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
          if (
            newUrl &&
            oldUrl &&
            (newUrl.url !== oldUrl.url || newUrl.environment_id !== oldUrl.environment_id)
          ) {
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
  { immediate: false }
)
</script>

<template>
  <!-- Iconify 图标 -->
  <div :title="props.title" v-if="parsedIcon.type === 'iconify'" class="site-icon iconify-wrapper">
    <Icon
      :icon="parsedIcon.name"
      :error-icon="true"
      width="100%"
      height="100%"
      :style="{ color: parsedIcon.color || undefined }"
    />
  </div>

  <!-- SVG Data URL - 使用 img 标签渲染（浏览器阻断 <img> 中 SVG 的脚本执行，防止 XSS） -->

  <!-- 普通图片（含 SVG data URI） -->
  <Image
    :title="props.title"
    v-else
    :src="displayIcon"
    class="site-icon"
    alt=""
    referrerpolicy="no-referrer"
    :img-placeholder="{ init: transparentPixel, loading: transparentPixel, nosrc: transparentPixel, error: errorIcon }"
  />
</template>

<style scoped lang="scss">
.site-icon {
  border-radius: 8px;
  background: var(--bg-input);
  padding: 4px;
  flex-shrink: 0;
  object-fit: contain;
  transition: all 0.3s ease;
}

.sites-grid.compact & {
  /* 紧凑模式下的 Iconify 图标容器 */
  .iconify-wrapper {
    width: 64px;
    height: 64px;
  }
}
</style>

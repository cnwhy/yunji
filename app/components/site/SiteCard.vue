<script setup lang="ts">
import type { Site, Environment, Category } from '~/types/database'
import SiteIcon from './SiteIcon.vue'
import ContextMenu from '@imengyu/vue3-context-menu'
import { h } from 'vue'
import Icon from '~/components/Icon.vue'
import { useTheme } from '~/composables/useTheme'

const siteRef = ref<HTMLElement | null>(null)
const { showToast } = useToast()
const { theme } = useTheme();
const { t } = useI18n()

// 卡片进入视口后才加载图标、发起延迟检测
const { hasBeenVisible } = useInViewport(siteRef, { rootMargin: '200px' })
const { isVisible: cardVisible } = useInViewport(siteRef, { rootMargin: '0px' })

const props = withDefaults(defineProps<{
  site: Site
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
  viewMode?: 'normal' | 'compact'
  categoryMenuItems?: any[]
  /** 首屏卡片：图标由 SSR 直出（其余卡片图标走 payload，HTML 里不重复） */
  eagerIcon?: boolean
}>(), {
  viewMode: 'normal'
})

const emit = defineEmits<{
  edit: [id: string]
  delete: [id: string]
  clone: [site: Site]
  dragEnterSite: []
  moveToCategory: [siteId: string, targetCategoryId: string | null]
}>()

// Ping 结果来自全页面共享的测速器，同一 URL 只检测一次
const { getResult, isPending, probe } = useLatencyProbe()
// 测速标签显隐跟随"启用延迟检测"总开关（关闭时隐藏标签），手动测速后临时显示结果
const { autoDetect } = useLatencySettings()
const manualPingVisible = ref(false)

const isMobileDevice = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  return navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches
}

const isSorting = () => {
  return siteRef.value?.classList.contains('dragging') || false;
}

// 获取当前环境的 URL
const currentUrl = computed(() => {
  const urls = props.site.site_urls
  if (!urls?.length) return ''

  const current = urls.find((u: any) => u.environment_id === props.currentEnvId)
  return current?.url || urls[0]?.url || ''
})

// 判断当前显示的URL是否属于当前环境
const isCurrentEnvUrl = computed(() => {
  const urls = props.site.site_urls
  if (!urls?.length || !props.currentEnvId) return false
  
  const current = urls.find((u: any) => u.environment_id === props.currentEnvId)
  return !!current?.url
})

// 获取实际显示URL的环境颜色（用于fallback情况）
const displayedEnvColor = computed(() => {
  const urls = props.site.site_urls
  if (!urls?.length) return null
  
  // 如果当前环境有URL，使用当前环境颜色
  const current = urls.find((u: any) => u.environment_id === props.currentEnvId)
  if (current?.url && props.currentEnvId && props.environments) {
    const env = props.environments.find(e => e.id === props.currentEnvId)
    return env?.color || null
  }
  
  // 否则使用第一个有URL的环境的颜色
  const firstUrl = urls[0]
  if (firstUrl?.environment_id && props.environments) {
    const env = props.environments.find(e => e.id === firstUrl.environment_id)
    return env?.color || null
  }
  
  return null
})

// 获取指定环境的 URL
const getUrlForEnv = (envId: string) => {
  const urls = props.site.site_urls
  if (!urls?.length) return ''

  const envUrl = urls.find((u: any) => u.environment_id === envId)
  return envUrl?.url || ''
}

// 获取当前环境的颜色
const currentEnvColor = computed(() => {
  if (!props.currentEnvId || !props.environments) return null
  const env = props.environments.find(e => e.id === props.currentEnvId)
  return env?.color || null
})

// 获取当前环境的名称
const currentEnvName = computed(() => {
  if (!props.currentEnvId || !props.environments) return ''
  const env = props.environments.find(e => e.id === props.currentEnvId)
  return env?.name || ''
})

// 当前 URL 的检测状态（共享缓存，切换环境时可直接复用其他卡片的结果）
const pingResult = computed(() => (currentUrl.value ? getResult(currentUrl.value) : null))
const pingValue = computed(() => pingResult.value?.latency ?? null)
const pingError = computed(() => pingResult.value?.error ?? null)
const isPinging = computed(() => (currentUrl.value ? isPending(currentUrl.value) : false))

// 手动检测：忽略缓存，强制重新测速
const checkPing = async () => {
  const url = currentUrl.value
  if (!url) return
  manualPingVisible.value = true
  await probe(url, { force: true })
}

useAutoLatencyProbe(currentUrl, cardVisible)
// 格式化ping值显示
const formattedPing = computed(() => {
  if (isPinging.value) return '...'
  if (pingError.value) return 'Failed'
  if (pingValue.value === null) return '-'

  if (pingValue.value < 100) return `${pingValue.value}ms`
  if (pingValue.value < 1000) return `${(pingValue.value / 1000).toFixed(1)}s`
  return `${(pingValue.value / 1000).toFixed(2)}s`
})

// Ping状态样式类
const pingStatusClass = computed(() => {
  if (isPinging.value) return 'ping-status-loading'
  if (pingError.value) return 'ping-status-error'
  if (pingValue.value === null) return 'ping-status-none'

  if (pingValue.value < 200) return 'ping-status-good'
  if (pingValue.value < 500) return 'ping-status-medium'
  return 'ping-status-slow'
})
const handleClick = (e: MouseEvent) => {
  // 执行跳转
  if (currentUrl.value) {
    window.open(currentUrl.value, '_blank')
  }
}

// 复制 URL 到剪贴板
const copyUrl = async () => {
  if (!currentUrl.value) return

  try {
    await navigator.clipboard.writeText(currentUrl.value)
    showToast(t('siteCard.linkCopied'))
  } catch {
    // 降级方案：使用传统方法
    fallbackCopyToClipboard(currentUrl.value)
  }
}

// 降级复制方法
const fallbackCopyToClipboard = (text: string) => {
  const textArea = document.createElement('textarea')
  textArea.value = text
  textArea.style.position = 'fixed'
  textArea.style.left = '-9999px'
  document.body.appendChild(textArea)
  textArea.select()

  try {
    document.execCommand('copy')
    showToast(t('siteCard.linkCopied'))
  } catch {
    showToast(t('siteCard.copyFailed'), true)
  } finally {
    document.body.removeChild(textArea)
  }
}

// 打开指定环境的链接
const openEnvUrl = (envId: string) => {
  const url = getUrlForEnv(envId)
  if (url) {
    window.open(url, '_blank')
  }
}

// 复制指定环境的 URL
const copyEnvUrl = async (envId: string) => {
  const url = getUrlForEnv(envId)
  if (!url) return

  try {
    await navigator.clipboard.writeText(url)
    showToast(t('siteCard.linkCopied'))
  } catch {
    fallbackCopyToClipboard(url)
  }
}

const showMenu = (e:MouseEvent) => {
  const menuTheme = theme.value === 'dark' ? 'yunji-dark' : 'default'
  ContextMenu.showContextMenu({
    x: e.x,
    y: e.y,
    theme: menuTheme,
    items: [
    // 打开和复制链接相关
    {
      label: t('common.open'),
      icon: () => h(Icon, { icon: 'mdi:open-in-new' }),
      onClick: () => handleClick(e as any),
      disabled: !currentUrl.value
    },
    {
      label: t('siteCard.copyUrl'),
      icon: () => h(Icon, { icon: 'mdi:content-copy' }),
      onClick: () => copyUrl(),
      disabled: !currentUrl.value
    },
    {
      label: t('siteCard.checkLatency'),
      icon: () => h(Icon, { icon: 'mdi:speedometer' }),
      onClick: () => checkPing(),
      disabled: !currentUrl.value
    },
    // 多环境操作（如果有多个环境）
    ...(props.environments && props.environments.length > 0 ? [
      {
        divided: 'self' as const
      },
      {
        label: t('siteCard.otherEnvironments'),
        icon: () => h(Icon, { icon: 'mdi:swap-horizontal' }),
        disabled: !props.environments!.some(env => env.id !== props.currentEnvId && !!getUrlForEnv(env.id)),
        children: [
          ...props.environments!
            .filter(env => env.id !== props.currentEnvId)
            .map(env => {
              const hasUrl = !!getUrlForEnv(env.id)
              return {
                icon: () => h('span', {
                  class: 'env-color-dot',
                  style: { '--env-color': env.color } as any
                }),
                label: () => h('div', { class: 'env-item' }, [
                  h('span', { class: 'env-name' }, env.name),
                  h('span', {
                    class: hasUrl ? 'env-url' : 'env-url-empty'
                  }, hasUrl ? getUrlForEnv(env.id) : t('siteCard.notConfigured'))
                ]),
                children: [
                  {
                    label: t('common.open'),
                    icon: () => h(Icon, { icon: 'mdi:open-in-new' }),
                    onClick: () => openEnvUrl(env.id),
                    disabled: !hasUrl
                  },
                  {
                    label: t('siteCard.copyUrl'),
                    icon: () => h(Icon, { icon: 'mdi:content-copy' }),
                    onClick: () => copyEnvUrl(env.id),
                    disabled: !hasUrl
                  }
                ],
                disabled: !hasUrl
              }
            })
        ]
      }
    ] : []),
    // 编辑操作
    {
      divided: 'self'
    },
    {
      label: t('common.edit'),
      icon: () => h(Icon, { icon: 'mdi:pencil' }),
      onClick: () => emit('edit', props.site.id)
    },
    {
      label: t('siteCard.clone'),
      icon: () => h(Icon, { icon: 'mdi:content-duplicate' }),
      onClick: () => emit('clone', props.site)
    },
    {
      label: t('common.delete'),
      icon: () => h(Icon, { icon: 'mdi:close' }),
      customClass: 'menu-item-danger',
      onClick: () => emit('delete', props.site.id)
    },
    // 分类管理
    {
      divided: 'self'
    },
    {
      label: t('siteCard.moveToCategory'),
      icon: () => h(Icon, { icon: 'mdi:folder-move' }),
      children: [
        ...(props.categories || [])
          .filter(cat => cat.id !== props.site.category_id)
          .map(cat => ({
            icon: () => h(Icon, { icon: 'mdi:folder' }),
            label: cat.name,
            onClick: () => emit('moveToCategory', props.site.id, cat.id)
          })),
        ...(props.site.category_id !== null ? [{
          icon: () => h(Icon, { icon: 'mdi:folder-outline' }),
          label: t('common.uncategorized'),
          onClick: () => emit('moveToCategory', props.site.id, null)
        }] : [])
      ]
    },
    ...(props.categoryMenuItems?.length ? [{
      divided: 'self' as const
    }, {
      label: t('category.categoryActions'),
      icon: () => h(Icon, { icon: 'mdi:folder-cog' }),
      children: props.categoryMenuItems
    }] : [])
    ]
  })
}

// 显示右键菜单
const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  if(!isMobileDevice()){
    return showMenu(e);
  }
  // 移动端延迟弹出菜单，避免和拖拽排序冲突
  setTimeout(() => {
    // 拖拽排序时可能同时触发 contextmenu，延迟后通过排序状态 class 放弃显示菜单。
    if (!isSorting()) {
      showMenu(e);
    }
  }, 500)
}
</script>

<template>
  <a ref="siteRef" class="site-card" target="_blank" :data-id="site.id" :href="currentUrl" @contextmenu="handleContextMenu">
    <SiteIcon :site-name="site.name" :site-icon="site.icon" :site-urls="site.site_urls" :title="site.remark"
      :visible="hasBeenVisible" :eager="eagerIcon" />
    <div class="site-info">
      <div class="site-name" :title="site.name">{{ site.name }}</div>
      <div v-if="site.remark" class="site-remark" :title="site.remark">{{ site.remark }}</div>
      <div class="site-url-wrapper">
        <span 
          v-if="displayedEnvColor" 
          class="env-color-indicator" 
          :class="{ 'fallback-env': !isCurrentEnvUrl }"
          :style="{ backgroundColor: displayedEnvColor }"
          :title="!isCurrentEnvUrl ? t('siteCard.currentEnvNotConfigured') : currentEnvName"
        ></span>
        <span v-if="currentUrl" class="site-url" :class="{ 'fallback-url': !isCurrentEnvUrl }" :title="currentUrl">
          {{ currentUrl }}
        </span>
        <span v-else class="site-url">{{ t('siteCard.noLink') }}</span>
        <span v-if="currentUrl" class="copy-url-btn" @click.prevent.stop="copyUrl" :title="t('siteCard.copyLink')">
          <Icon icon="mdi:content-copy" :width="14" :height="14" />
        </span>
      </div>

      <!-- Ping值显示（常规模式：完整显示，紧凑模式：仅颜色指示） -->
      <div v-if="(autoDetect || manualPingVisible) && currentUrl && (isPinging || pingError || pingValue !== null)" class="ping-display"
        :class="[pingStatusClass, { 'ping-compact': viewMode === 'compact' }]" @click.prevent.stop="checkPing"
        :title="formattedPing">
        <!-- 常规模式：显示图标和数值 -->
        <template v-if="viewMode !== 'compact'">
          <Icon v-if="isPinging" icon="mdi:loading" :width="12" :height="12" class="ping-icon-loading" />
          <Icon v-else-if="pingError" icon="mdi:alert-circle" :width="12" :height="12" class="ping-icon-error" />
          <Icon v-else-if="pingValue !== null" icon="mdi:speedometer" :width="12" :height="12" class="ping-icon" />
          <Icon v-else icon="mdi:speedometer" :width="12" :height="12" class="ping-icon" />
          <span class="ping-value">{{ formattedPing }}</span>
        </template>
        <!-- 紧凑模式：仅显示测速仪图标 -->
        <template v-else>
          <Icon v-if="isPinging" icon="mdi:loading" :width="10" :height="10" class="ping-compact-icon-loading" />
          <Icon v-else-if="pingError" icon="mdi:alert-circle" :width="10" :height="10"
            class="ping-compact-icon-error" />
          <Icon v-else-if="pingValue !== null" icon="mdi:speedometer" :width="10" :height="10"
            class="ping-compact-icon" />
          <Icon v-else icon="mdi:speedometer" :width="10" :height="10" class="ping-compact-icon" />
        </template>
      </div>
    </div>

    <!-- 常规模式下的菜单按钮 -->
    <span class="menu-trigger-btn" @click.prevent.stop="handleContextMenu" :title="t('siteCard.moreActions')">
      <Icon icon="mdi:dots-vertical" :width="18" :height="18" />
    </span>
  </a>
</template>

<style lang="scss">
.sites-grid {
  &:not(.compact) .site-card:hover {
    .ping-display {
      right: 32px;
    }
  }
  &.compact .site-card:hover {
    overflow: inherit;
    .ping-display {
      right: 1px;
      top: 1px;
    }
  }
}

/* Ping显示样式 - 奶油溢出效果 */
.ping-display {
  position: absolute;
  top: 0;
  right: 10px;
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  padding: 0px 5px 2px 5px;
  border-radius: 0 0 8px 8px;
  background: rgba(0, 0, 0, 0.08);
  // backdrop-filter: blur(1px);
  cursor: pointer;
  transition: all 0.2s ease;
  z-index: 10;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  transform-origin: top center;
  transform: scale(0.83);

  /* 左侧奶油溢出效果 - 平滑过渡 */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: -6px;
    width: 6px;
    height: 6px;
    background: inherit;
    clip-path: path('M 6,0 L 6,6 Q 6,0 0,0 L 6,0 Z');
  }

  /* 右侧奶油溢出效果 - 平滑过渡 */
  &::after {
    content: '';
    position: absolute;
    top: 0;
    right: -6px;
    width: 6px;
    height: 6px;
    background: inherit;
    clip-path: path('M 0,0 L 0,6 Q 0,0 6,0 L 0,0 Z');
  }

  &:hover {
    background: rgba(0, 0, 0, 0.15);
    transform: scale(0.83);
    box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
  }









  /* 紧凑模式下的 Ping 显示 */
  &.ping-compact {
    right: 8px;
    left: auto;
    padding: 0;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    transform: rotateX(20deg);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;

    &::before,
    &::after {
      display: none;
    }

    &:hover {
      transform: rotateX(20deg) scale(1.2);
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
    }
  }
}

/* 紧凑模式下的测速仪图标 */
.ping-compact-icon,
.ping-compact-icon-loading,
.ping-compact-icon-error {
  color: inherit;
}

.ping-compact-icon-loading {
  animation: spin 1s linear infinite;
}

.ping-value {
  font-weight: 600;
  min-width: 28px;
  text-align: center;
  letter-spacing: 0.3px;
}

.ping-icon {
  opacity: 0.7;
}

.ping-icon-loading {
  animation: spin 1s linear infinite;
  color: #3b82f6;
}

.ping-icon-error {
  color: #6b7280;
}

/* Ping状态颜色 */
.ping-status-good {
  background: rgba(34, 197, 94, 0.2);
  color: #16a34a;

  &:hover {
    background: rgba(34, 197, 94, 0.2);
  }
}

.ping-status-medium {
  background: rgba(245, 158, 11, 0.2);
  color: #d97706;

  &:hover {
    background: rgba(245, 158, 11, 0.2);
  }
}

.ping-status-slow {
  background: rgba(239, 68, 68, 0.2);
  color: #dc2626;

  &:hover {
    background: rgba(239, 68, 68, 0.2);
  }
}

.ping-status-error {
  background: rgba(107, 114, 128, 0.2);
  color: #4b5563;

  &:hover {
    background: rgba(107, 114, 128, 0.2);
  }
}

.ping-status-loading {
  background: rgba(59, 130, 246, 0.2);
  color: #2563eb;

  &:hover {
    background: rgba(59, 130, 246, 0.2);
  }
}

.ping-status-none {
  background: rgba(107, 114, 128, 0.2);
  color: #6b7280;

  &:hover {
    background: rgba(107, 114, 128, 0.2);
  }
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

/* 暗色主题适配 */
[data-theme="dark"] {
  .ping-display {
    background: rgba(0, 0, 0, 0.35);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);

    &:hover {
      background: rgba(0, 0, 0, 0.5);
      box-shadow: 0 3px 6px rgba(0, 0, 0, 0.4);
    }
  }

  .ping-status-good {
    background: rgba(34, 197, 94, 0.15);
    color: #4ade80;

    &:hover {
      background: rgba(34, 197, 94, 0.25);
    }
  }

  .ping-status-medium {
    background: rgba(245, 158, 11, 0.15);
    color: #fbbf24;

    &:hover {
      background: rgba(245, 158, 11, 0.25);
    }
  }

  .ping-status-slow {
    background: rgba(239, 68, 68, 0.15);
    color: #f87171;

    &:hover {
      background: rgba(239, 68, 68, 0.25);
    }
  }

  .ping-status-error {
    background: rgba(156, 163, 175, 0.15);
    color: #6b7280;

    &:hover {
      background: rgba(156, 163, 175, 0.25);
    }
  }

  .ping-status-loading {
    background: rgba(59, 130, 246, 0.15);
    color: #60a5fa;

    &:hover {
      background: rgba(59, 130, 246, 0.25);
    }
  }

  .ping-status-none {
    background: rgba(156, 163, 175, 0.15);
    color: #9ca3af;

    &:hover {
      background: rgba(156, 163, 175, 0.25);
    }
  }
}
</style>

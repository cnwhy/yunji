<script setup lang="ts">
import type { Site, Environment, Category } from '~/types/database'
import SiteIcon from './SiteIcon.vue'
import ContextMenu from '@imengyu/vue3-context-menu'
import { watch, h } from 'vue'
import Icon from '~/components/Icon.vue'
import { useTheme } from '~/composables/useTheme'

const siteRef = ref(null)
const { showToast } = useToast()
const { theme } = useTheme();

const props = withDefaults(defineProps<{
  site: Site
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
  viewMode?: 'normal' | 'compact'
  categoryMenuItems?: any[]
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

// Ping相关状态
const pingValue = ref<number | null>(null)
const lastPingTime = ref<string | null>(null)
const isPinging = ref(false)
const pingError = ref<string | null>(null)
const autoPingTimer = ref<NodeJS.Timeout | null>(null)
const pingCheckTimer = ref<NodeJS.Timeout | null>(null)

const isMobileDevice = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  return navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches
}

const isSorting = () => {
  let dom = siteRef.value as unknown as HTMLDivElement
  return dom?.classList.contains('dragging') || false;
}

// 清除自动ping定时器
const clearAutoPingTimer = () => {
  if (autoPingTimer.value) {
    clearTimeout(autoPingTimer.value)
    autoPingTimer.value = null
  }
}

// 重置ping状态
const resetPingState = () => {
  pingValue.value = null
  lastPingTime.value = null
  pingError.value = null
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

// 纯前端Ping检测函数 - 使用Fetch API
const checkPing = async () => {
  if (!currentUrl.value || isPinging.value) return

  isPinging.value = true
  pingError.value = null

  const startTime = performance.now()
  let timedOut = false

  // 使用fetch发送HEAD请求
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 5000)

  try {
    await fetch(currentUrl.value, {
      method: 'HEAD',
      signal: controller.signal,
      mode: 'no-cors', // 处理CORS问题
      cache: 'no-cache'
    })

    clearTimeout(timeoutId)

    // 如果超时了，不显示ping值
    if (timedOut) {
      pingError.value = 'Timeout'
      pingValue.value = null
      return
    }

    const endTime = performance.now()
    const pingTime = Math.round(endTime - startTime)

    pingValue.value = pingTime
    lastPingTime.value = new Date().toISOString()

  } catch (error: any) {
    clearTimeout(timeoutId)

    // 区分超时和其他错误
    if (timedOut || error.name === 'AbortError') {
      pingError.value = 'Timeout'
      pingValue.value = null
    } else {
      pingError.value = error.message || 'Ping failed'
      pingValue.value = null
    }
  } finally {
    isPinging.value = false
  }
}



// 自动检测ping（延迟执行，避免页面加载时大量请求）
const scheduleAutoPing = () => {
  // 如果当前已经有ping值且不超过5分钟，不自动检测
  if (pingValue.value !== null && lastPingTime.value) {
    const lastPingDate = new Date(lastPingTime.value)
    const now = new Date()
    const minutesDiff = (now.getTime() - lastPingDate.getTime()) / (1000 * 60)

    if (minutesDiff < 5) {
      return
    }
  }

  // 延迟 2-5 秒随机时间后自动检测，避免同时发起大量请求
  const delay = 2000 + Math.random() * 3000
  autoPingTimer.value = setTimeout(() => {
    if (currentUrl.value && !isPinging.value) {
      checkPing()
    }
  }, delay)
}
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
    showToast('链接已复制')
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
    showToast('链接已复制')
  } catch {
    showToast('复制失败', true)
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
    showToast('链接已复制')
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
      label: '打开',
      icon: () => h(Icon, { icon: 'mdi:open-in-new' }),
      onClick: () => handleClick(e as any),
      disabled: !currentUrl.value
    },
    {
      label: '复制 URL',
      icon: () => h(Icon, { icon: 'mdi:content-copy' }),
      onClick: () => copyUrl(),
      disabled: !currentUrl.value
    },
    {
      label: '检测延迟',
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
        label: '其他环境',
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
                  }, hasUrl ? getUrlForEnv(env.id) : '未配置')
                ]),
                children: [
                  {
                    label: '打开',
                    icon: () => h(Icon, { icon: 'mdi:open-in-new' }),
                    onClick: () => openEnvUrl(env.id),
                    disabled: !hasUrl
                  },
                  {
                    label: '复制 URL',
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
      label: '编辑',
      icon: () => h(Icon, { icon: 'mdi:pencil' }),
      onClick: () => emit('edit', props.site.id)
    },
    {
      label: '克隆',
      icon: () => h(Icon, { icon: 'mdi:content-duplicate' }),
      onClick: () => emit('clone', props.site)
    },
    {
      label: '删除',
      icon: () => h(Icon, { icon: 'mdi:close' }),
      customClass: 'menu-item-danger',
      onClick: () => emit('delete', props.site.id)
    },
    // 分类管理
    {
      divided: 'self'
    },
    {
      label: '移动到分类',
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
          label: '未分类',
          onClick: () => emit('moveToCategory', props.site.id, null)
        }] : [])
      ]
    },
    ...(props.categoryMenuItems?.length ? [{
      divided: 'self' as const
    }, {
      label: '分类操作',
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
// 组件挂载时安排自动检测
onMounted(() => {
  scheduleAutoPing()
})

// 监听视图模式变化，从紧凑模式切换到正常模式时重新调度
watch(() => props.viewMode, (newMode, oldMode) => {
  if (oldMode === 'compact' && newMode !== 'compact') {
    // 从紧凑模式切换到正常模式，清除之前的定时器并重新调度
    clearAutoPingTimer()
    scheduleAutoPing()
  }
})

// 监听URL变化，当URL改变时重新检测ping
watch(currentUrl, (newUrl, oldUrl) => {
  // URL确实发生变化时才重新检测
  if (newUrl && newUrl !== oldUrl) {
    // 清除之前的定时器并重置状态
    clearAutoPingTimer()
    resetPingState()
    // 延迟后重新检测
    const delay = 1000 + Math.random() * 2000
    autoPingTimer.value = setTimeout(() => {
      if (currentUrl.value && !isPinging.value) {
        checkPing()
      }
    }, delay)
  }
})

// 组件卸载时清除定时器
onUnmounted(() => {
  clearAutoPingTimer()
  if (pingCheckTimer.value) {
    clearTimeout(pingCheckTimer.value)
  }
})
</script>

<template>
  <div ref="siteRef" class="site-card" :data-id="site.id" @click="handleClick" @contextmenu="handleContextMenu">
    <SiteIcon :site-name="site.name" :site-icon="site.icon" :site-urls="site.site_urls" :title="site.remark" />
    <div class="site-info">
      <div class="site-name" :title="site.name">{{ site.name }}</div>
      <div v-if="site.remark" class="site-remark" :title="site.remark">{{ site.remark }}</div>
      <div class="site-url-wrapper">
        <span 
          v-if="displayedEnvColor" 
          class="env-color-indicator" 
          :class="{ 'fallback-env': !isCurrentEnvUrl }"
          :style="{ backgroundColor: displayedEnvColor }"
          :title="!isCurrentEnvUrl ? `当前环境未配置，显示的是其他环境的URL` : currentEnvName"
        ></span>
        <span v-if="currentUrl" class="site-url" :class="{ 'fallback-url': !isCurrentEnvUrl }" :title="currentUrl">
          {{ currentUrl }}
        </span>
        <span v-else class="site-url">未配置链接</span>
        <button v-if="currentUrl" class="copy-url-btn" @click.stop="copyUrl" title="复制链接">
          <Icon icon="mdi:content-copy" :width="14" :height="14" />
        </button>
      </div>

      <!-- Ping值显示（常规模式：完整显示，紧凑模式：仅颜色指示） -->
      <div v-if="currentUrl && (isPinging || pingError || pingValue !== null)" class="ping-display"
        :class="[pingStatusClass, { 'ping-compact': viewMode === 'compact' }]" @click.stop="checkPing"
        :title="formattedPing">
        <!-- 常规模式：显示图标和数值 -->
        <template v-if="viewMode !== 'compact'">
          <Icon v-if="isPinging" icon="mdi:loading" :width="12" :height="12" class="ping-icon-loading" />
          <Icon v-else-if="pingError" icon="mdi:alert-circle" :width="12" :height="12" class="ping-icon-error" />
          <Icon v-else-if="pingValue !== null" icon="mdi:speedometer" :width="12" :height="12" class="ping-icon" />
          <Icon v-else icon="mdi:speedometer-outline" :width="12" :height="12" class="ping-icon" />
          <span class="ping-value">{{ formattedPing }}</span>
        </template>
        <!-- 紧凑模式：仅显示测速仪图标 -->
        <template v-else>
          <Icon v-if="isPinging" icon="mdi:loading" :width="10" :height="10" class="ping-compact-icon-loading" />
          <Icon v-else-if="pingError" icon="mdi:alert-circle" :width="10" :height="10"
            class="ping-compact-icon-error" />
          <Icon v-else-if="pingValue !== null" icon="mdi:speedometer" :width="10" :height="10"
            class="ping-compact-icon" />
          <Icon v-else icon="mdi:speedometer-outline" :width="10" :height="10" class="ping-compact-icon" />
        </template>
      </div>
    </div>

    <!-- 常规模式下的菜单按钮 -->
    <button class="menu-trigger-btn" @click.stop="handleContextMenu" title="更多操作">
      <Icon icon="mdi:dots-vertical" :width="18" :height="18" />
    </button>
  </div>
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
  backdrop-filter: blur(1px);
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
  color: #ef4444;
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
  background: rgba(239, 68, 68, 0.2);
  color: #dc2626;

  &:hover {
    background: rgba(239, 68, 68, 0.2);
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
:global([data-theme="dark"]) {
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
    background: rgba(239, 68, 68, 0.15);
    color: #f87171;

    &:hover {
      background: rgba(239, 68, 68, 0.25);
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

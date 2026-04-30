<script setup lang="ts">
import type { Site, Environment, Category } from '~/types/database'
import SiteIcon from './SiteIcon.vue'
import { Icon } from '@iconify/vue'
import ContextMenu from '@imengyu/vue3-context-menu'
import '@imengyu/vue3-context-menu/lib/vue3-context-menu.css'

const { showToast } = useToast()

const props = withDefaults(defineProps<{
  site: Site
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
  viewMode?: 'normal' | 'compact'
}>(), {
  viewMode: 'normal'
})

const emit = defineEmits<{
  edit: [id: string]
  delete: [id: string]
  clone: [site: Site]
  dragStart: [e: DragEvent, id: string, categoryId: string | null]
  dragOver: [e: DragEvent, id: string]
  dragLeave: []
  drop: [e: DragEvent]
  dragEnd: [e: DragEvent]
  dragEnterSite: []
  moveToCategory: [siteId: string, targetCategoryId: string | null]
}>()


// 获取当前环境的 URL
const currentUrl = computed(() => {
  const urls = props.site.site_urls
  if (!urls?.length) return ''
  
  const current = urls.find((u: any) => u.environment_id === props.currentEnvId)
  return current?.url || urls[0]?.url || ''
})

// 获取指定环境的 URL
const getUrlForEnv = (envId: string) => {
  const urls = props.site.site_urls
  if (!urls?.length) return ''
  
  const envUrl = urls.find((u: any) => u.environment_id === envId)
  return envUrl?.url || ''
}
const handleDragStart = (e: DragEvent) => {
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', props.site.id)
  }
  emit('dragStart', e, props.site.id, props.site.category_id)
}

// 处理拖拽进入（阻止冒泡，避免触发容器反馈）
const handleDragEnter = (e: DragEvent) => {
  e.stopPropagation()
  // 通知父组件清除容器反馈
  emit('dragEnterSite')
}

// 处理拖拽经过（阻止冒泡，避免触发容器反馈）
const handleDragOver = (e: DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
  // 仍然需要通知父组件更新 dragOverSiteId
  emit('dragOver', e, props.site.id)
}

// 处理拖拽开始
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

// 显示右键菜单
const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  
  // 根据当前主题设置菜单主题
  const currentTheme = document.documentElement.getAttribute('data-theme')
  const menuTheme = currentTheme === 'dark' ? 'yunji-dark' : 'default'
  
  ContextMenu.showContextMenu({
    x: e.x,
    y: e.y,
    theme: menuTheme,
    items: [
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
      ...(props.environments && props.environments.length > 0 ? [
        {
          divided: 'self' as const
        },
        {
          label: '在其他环境中打开',
          icon: () => h(Icon, { icon: 'mdi:swap-horizontal' }),
          children: props.environments!
            .filter(env => env.id !== props.currentEnvId)
            .map(env => ({
              icon: () => h('span', { 
                class: 'env-color-dot',
                style: { '--env-color': env.color } as any
              }),
              label: () => h('div', { class: 'env-item' }, [
                h('span', { class: 'env-name' }, env.name),
                h('span', { 
                  class: getUrlForEnv(env.id) ? 'env-url' : 'env-url-empty' 
                }, getUrlForEnv(env.id) || '未配置')
              ]),
              onClick: () => openEnvUrl(env.id)
            }))
        }
      ] : [])
    ]
  })
}
</script>

<template>
  <div 
    class="site-card" 
    :class="{ 'compact': viewMode === 'compact' }"
    draggable="true"
    :data-id="site.id"
    @dragstart="handleDragStart"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="emit('dragLeave')"
    @drop="(e) => emit('drop', e)"
    @dragend="(e) => emit('dragEnd', e)"
    @contextmenu="handleContextMenu"
    @click="handleClick"
  >
    <SiteIcon 
      :site-name="site.name"
      :site-icon="site.icon"
      :site-urls="site.site_urls"
      :title="site.remark"
    />
    <div v-if="viewMode !== 'compact'" class="site-info">
      <div class="site-name" :title="site.name">{{ site.name }}</div>
      <div v-if="site.remark" class="site-remark" :title="site.remark">{{ site.remark }}</div>
      <div class="site-url-wrapper">
        <span v-if="currentUrl" class="site-url" :title="currentUrl">
          {{ currentUrl }}
        </span>
        <span v-else class="site-url">未配置链接</span>
        <button 
          v-if="currentUrl"
          class="copy-url-btn" 
          @click.stop="copyUrl" 
          title="复制链接"
        >
          <Icon icon="mdi:content-copy" :width="14" :height="14" />
        </button>
      </div>
    </div>
    <div v-else class="site-name-compact" :title="site.name">{{ site.name }}</div>
    
    <!-- 常规模式下的菜单按钮 -->
    <button 
      v-if="viewMode !== 'compact'"
      class="menu-trigger-btn"
      @click.stop="handleContextMenu"
      title="更多操作"
    >
      <Icon icon="mdi:dots-vertical" :width="18" :height="18" />
    </button>
  </div>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

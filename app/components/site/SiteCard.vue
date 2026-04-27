<script setup lang="ts">
import type { Site, Environment, Category } from '~/types/database'
import { useContextMenu } from '~/composables/useContextMenu'
import SiteIcon from './SiteIcon.vue'
import { Icon } from '@iconify/vue'

const { showToast } = useToast()

const props = defineProps<{
  site: Site
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
  viewMode?: 'normal' | 'compact'
}>()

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
  if (!props.site.site_urls?.length) return ''
  const current = props.site.site_urls.find(
    u => u.environment_id === props.currentEnvId
  )
  return current?.url || props.site.site_urls?.[0]?.url || ''
})

// 长按检测状态
const isLongPress = ref(false)
const longPressTimer = ref<number | null>(null)
const LONG_PRESS_DURATION = 500 // 长按阈值：500ms

// 处理鼠标/触摸按下
const handlePointerDown = (e: MouseEvent | TouchEvent) => {
  // 右键不触发
  if ('button' in e && e.button === 2) return
  
  isLongPress.value = false
  
  // 设置长按定时器
  longPressTimer.value = window.setTimeout(() => {
    isLongPress.value = true
  }, LONG_PRESS_DURATION)
}

// 处理鼠标/触摸释放
const handlePointerUp = (e: MouseEvent | TouchEvent) => {
  // 清除定时器
  if (longPressTimer.value !== null) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
  
  hasDragged.value = false
  isLongPress.value = false
}

// 处理鼠标/触摸移动
const handlePointerMove = () => {
  // 如果正在拖拽，不要干扰
  if (hasDragged.value) return
  
  // 如果移动了，取消长按
  if (longPressTimer.value !== null) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
}

// 跟踪是否发生了拖拽
const hasDragged = ref(false)

// 处理拖拽开始
const handleDragStart = (e: DragEvent) => {
  hasDragged.value = true
  emit('dragStart', e, props.site.id, props.site.category_id)
}

// 处理拖拽结束
const handleDragEnd = (e: DragEvent) => {
  hasDragged.value = false
  emit('dragEnd', e)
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

// 处理点击事件 - 执行跳转逻辑
const handleClick = (e: MouseEvent) => {
  // 如果是编辑/删除按钮的点击，不处理
  if ((e.target as HTMLElement).closest('.action-btn')) {
    return
  }
  
  // 如果是长按或拖拽，不执行跳转
  if (isLongPress.value || hasDragged.value) {
    return
  }
  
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
  } catch (err) {
    // 降级方案：使用传统方法
    const textArea = document.createElement('textarea')
    textArea.value = currentUrl.value
    document.body.appendChild(textArea)
    textArea.select()
    try {
      document.execCommand('copy')
      showToast('链接已复制')
    } catch (e) {
      showToast('复制失败', true)
    }
    document.body.removeChild(textArea)
  }
}

// 右键菜单状态
const showContextMenu = ref(false)
const contextMenuX = ref(0)
const contextMenuY = ref(0)

// 使用全局菜单管理器
const { activate: activateMenu, isActive: isMenuActive } = useContextMenu()

// 获取指定环境的 URL
const getUrlForEnv = (envId: string) => {
  if (!props.site.site_urls?.length) return ''
  const envUrl = props.site.site_urls.find(u => u.environment_id === envId)
  return envUrl?.url || ''
}

// 处理右键点击
const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  
  // 激活当前菜单（会自动关闭其他菜单）
  activateMenu()
  
  // 获取视口尺寸
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  
  // 菜单的预估尺寸（需要根据实际内容动态调整）
  const menuWidth = 350
  const menuHeight = 300
  
  // 初始位置为鼠标位置
  let x = e.clientX
  let y = e.clientY
  
  // 如果右侧空间不足，向左偏移
  if (x + menuWidth > viewportWidth) {
    x = viewportWidth - menuWidth - 10
  }
  
  // 如果底部空间不足，向上偏移
  if (y + menuHeight > viewportHeight) {
    y = viewportHeight - menuHeight - 10
  }
  
  // 确保不会出现负值或过小值
  x = Math.max(10, x)
  y = Math.max(10, y)
  
  contextMenuX.value = x
  contextMenuY.value = y
  showContextMenu.value = true
}

// 关闭右键菜单
const closeContextMenu = () => {
  showContextMenu.value = false
}

// 打开指定环境的链接
const openEnvUrl = (envId: string) => {
  const url = getUrlForEnv(envId)
  if (url) {
    window.open(url, '_blank')
  }
  closeContextMenu()
}

// 处理编辑操作
const handleEdit = () => {
  emit('edit', props.site.id)
  closeContextMenu()
}

// 处理删除操作
const handleDelete = () => {
  emit('delete', props.site.id)
  closeContextMenu()
}

// 处理移动到分类
const handleMoveToCategory = (targetCategoryId: string | null) => {
  emit('moveToCategory', props.site.id, targetCategoryId)
  closeContextMenu()
}

// 处理克隆操作
const handleClone = () => {
  // 通过emit通知父组件进行克隆
  emit('clone', props.site)
  closeContextMenu()
}

// 监听点击外部关闭菜单
onMounted(() => {
  document.addEventListener('click', closeContextMenu)
})

onUnmounted(() => {
  document.removeEventListener('click', closeContextMenu)
})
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
    <div v-if="viewMode !== 'compact'" class="site-actions">
      <button 
        class="action-btn" 
        @click.stop="emit('edit', site.id)" 
        title="编辑"
      >
        <Icon icon="mdi:pencil" :width="16" :height="16" />
      </button>
      <button 
        class="action-btn" 
        @click.stop="handleClone" 
        title="克隆"
      >
        <Icon icon="mdi:content-duplicate" :width="16" :height="16" />
      </button>
      <button 
        class="action-btn del" 
        @click.stop="emit('delete', site.id)" 
        title="删除"
      >
        <Icon icon="mdi:close" :width="16" :height="16" />
      </button>
    </div>
    
    <!-- 右键菜单 - 使用 Teleport 渲染到 body -->
    <Teleport to="body">
      <div 
        v-if="showContextMenu && isMenuActive()" 
        class="context-menu"
        :style="{ left: contextMenuX + 'px', top: contextMenuY + 'px' }"
        @click.stop
      >
        <!-- 紧凑模式下显示编辑、克隆和删除选项 -->
        <template v-if="viewMode === 'compact'">
          <button class="context-menu-item" @click.stop="handleEdit">
            <Icon icon="mdi:pencil" :width="16" :height="16" />
            <span>编辑</span>
          </button>
          <button class="context-menu-item" @click.stop="handleClone">
            <Icon icon="mdi:content-duplicate" :width="16" :height="16" />
            <span>克隆</span>
          </button>
          <button class="context-menu-item" @click.stop="handleDelete">
            <Icon icon="mdi:close" :width="16" :height="16" style="color: var(--danger)" />
            <span>删除</span>
          </button>
          <div class="dropdown-divider"></div>
        </template>
        
        <!-- 移动到分类选项 -->
        <div class="context-menu-header">移动到分类</div>
        <button
          v-for="cat in categories"
          :key="cat.id"
          v-show="cat.id !== site.category_id"
          class="context-menu-item"
          @click.stop="handleMoveToCategory(cat.id)"
        >
          <span>{{ cat.name }}</span>
        </button>
        <button
          v-show="site.category_id !== null"
          class="context-menu-item"
          @click.stop="handleMoveToCategory(null)"
        >
          <span>未分类</span>
        </button>
        
        <div v-if="environments && environments.length > 0" class="dropdown-divider"></div>
        
        <!-- 环境切换选项 -->
        <template v-if="environments && environments.length > 0">
          <div class="context-menu-header">在其他环境中打开</div>
          <button
            v-for="env in environments"
            :key="env.id"
            v-show="env.id !== currentEnvId"
            class="context-menu-item"
            @click.stop="openEnvUrl(env.id)"
          >
            <span 
              class="env-color-dot" 
              :style="{ backgroundColor: env.color }"
            ></span>
            <span class="env-name">{{ env.name }}</span>
            <span v-if="getUrlForEnv(env.id)" class="env-url">{{ getUrlForEnv(env.id) }}</span>
            <span v-else class="env-url-empty">未配置</span>
          </button>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

<script setup lang="ts">
import type { Site, Environment, Category } from '~/types/database'
import { useContextMenu } from '~/composables/useContextMenu'
import SiteIcon from './SiteIcon.vue'
import { Icon } from '@iconify/vue'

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


// 处理拖拽开始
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

// 处理点击事件 - 执行跳转逻辑
const handleClick = (e: MouseEvent) => {
  // 执行跳转
  if (currentUrl.value) {
    window.open(currentUrl.value, '_blank')
  }
}

// 处理菜单按钮点击
const handleMenuClick = (e: MouseEvent) => {
  e.preventDefault()
  
  // 激活当前菜单（会自动关闭其他菜单）
  activateMenu()
  
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const pos = calculateMenuPosition(rect.right, rect.bottom)
  contextMenuX.value = pos.x
  contextMenuY.value = pos.y
  showContextMenu.value = true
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

// 右键菜单配置
const MENU_WIDTH = 350
const MENU_OFFSET = 10

const showContextMenu = ref(false)
const contextMenuX = ref(0)
const contextMenuY = ref(0)
const contextMenuRef = ref<HTMLElement | null>(null)

// 二级菜单状态
const showMoveSubmenu = ref(false)
const showEnvSubmenu = ref(false)
const submenuX = ref(0)
const submenuY = ref(0)

// 使用全局菜单管理器
const { activate: activateMenu, isActive: isMenuActive } = useContextMenu()

// 计算菜单位置（确保在视口内）
const calculateMenuPosition = (clientX: number, clientY: number) => {
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  
  let x = clientX
  let y = clientY
  
  // 如果右侧空间不足，向左偏移
  if (x + MENU_WIDTH > viewportWidth) {
    x = viewportWidth - MENU_WIDTH - MENU_OFFSET
  }
  
  // 延迟获取菜单实际高度（因为菜单可能还未渲染）
  setTimeout(() => {
    if (contextMenuRef.value) {
      const menuHeight = contextMenuRef.value.offsetHeight
      
      // 如果底部空间不足，向上偏移
      if (y + menuHeight > viewportHeight) {
        y = viewportHeight - menuHeight - MENU_OFFSET
      }
      
      // 确保不会出现负值或过小值
      y = Math.max(MENU_OFFSET, y)
      contextMenuY.value = y
    }
  }, 0)
  
  // 确保不会出现负值或过小值
  return {
    x: Math.max(MENU_OFFSET, x),
    y: Math.max(MENU_OFFSET, y)
  }
}

// 处理右键点击
const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  
  // 激活当前菜单（会自动关闭其他菜单）
  activateMenu()
  
  const pos = calculateMenuPosition(e.clientX, e.clientY)
  contextMenuX.value = pos.x
  contextMenuY.value = pos.y
  showContextMenu.value = true
}

// 关闭右键菜单
const closeContextMenu = () => {
  showContextMenu.value = false
  showMoveSubmenu.value = false
  showEnvSubmenu.value = false
}

// 显示移动子菜单
const showMoveMenu = (e: MouseEvent) => {
  e.stopPropagation()
  showMoveSubmenu.value = true
  showEnvSubmenu.value = false
  
  // 计算子菜单位置（在主菜单右侧，减小间距）
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  submenuX.value = rect.right + 2 // 减小到 2px 间距
  submenuY.value = rect.top
}

// 显示环境子菜单
const showEnvMenu = (e: MouseEvent) => {
  e.stopPropagation()
  showEnvSubmenu.value = true
  showMoveSubmenu.value = false
  
  // 计算子菜单位置（在主菜单右侧，减小间距）
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  submenuX.value = rect.right + 2 // 减小到 2px 间距
  submenuY.value = rect.top
}

// 打开指定环境的链接
const openEnvUrl = (envId: string) => {
  const url = getUrlForEnv(envId)
  if (url) {
    window.open(url, '_blank')
  }
  closeContextMenu()
}

// 事件处理函数（保持简洁）
const handleEdit = () => {
  emit('edit', props.site.id)
  closeContextMenu()
}

const handleDelete = () => {
  emit('delete', props.site.id)
  closeContextMenu()
}

const handleMoveToCategory = (targetCategoryId: string | null) => {
  emit('moveToCategory', props.site.id, targetCategoryId)
  closeContextMenu()
}

const handleClone = () => {
  emit('clone', props.site)
  closeContextMenu()
}

// 生命周期钩子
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
    
    <!-- 常规模式下的菜单按钮 -->
    <button 
      v-if="viewMode !== 'compact'"
      class="menu-trigger-btn"
      @click.stop="handleMenuClick"
      title="更多操作"
    >
      <Icon icon="mdi:dots-vertical" :width="18" :height="18" />
    </button>
    
    <!-- 右键菜单 - 使用 Teleport 渲染到 body -->
    <Teleport to="body">
      <div 
        v-if="showContextMenu && isMenuActive()" 
        ref="contextMenuRef"
        class="context-menu"
        :style="{ left: contextMenuX + 'px', top: contextMenuY + 'px' }"
        @click.stop
      >
        <!-- 编辑、克隆和删除选项 -->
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
        
        <!-- 移动到分类选项 -->
        <div class="context-menu-item-wrapper">
          <button
            class="context-menu-item has-submenu"
            @mouseenter="showMoveMenu"
          >
            <Icon icon="mdi:folder-move" :width="16" :height="16" />
            <span>移动到分类</span>
            <Icon icon="mdi:chevron-right" :width="16" :height="16" style="margin-left: auto" />
          </button>
          
          <!-- 移动到分类子菜单 -->
          <Teleport to="body">
            <div 
              v-if="showMoveSubmenu && isMenuActive()" 
              class="context-menu submenu"
              :style="{ left: submenuX + 'px', top: submenuY + 'px' }"
              @click.stop
              @mouseenter="showMoveSubmenu = true"
              @mouseleave="showMoveSubmenu = false"
            >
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
            </div>
          </Teleport>
        </div>
        
        <div v-if="environments && environments.length > 0" class="dropdown-divider"></div>
        
        <!-- 环境切换选项 -->
        <template v-if="environments && environments.length > 0">
          <div class="context-menu-item-wrapper">
            <button
              class="context-menu-item has-submenu"
              @mouseenter="showEnvMenu"
            >
              <Icon icon="mdi:swap-horizontal" :width="16" :height="16" />
              <span>在其他环境中打开</span>
              <Icon icon="mdi:chevron-right" :width="16" :height="16" style="margin-left: auto" />
            </button>
            
            <!-- 环境切换子菜单 -->
            <Teleport to="body">
              <div 
                v-if="showEnvSubmenu && isMenuActive()" 
                class="context-menu submenu"
                :style="{ left: submenuX + 'px', top: submenuY + 'px' }"
                @click.stop
                @mouseenter="showEnvSubmenu = true"
                @mouseleave="showEnvSubmenu = false"
              >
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
              </div>
            </Teleport>
          </div>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

<script setup lang="ts">
import type { Site, Category, Environment } from '~/types/database'
import { useDragState } from '~/composables/useDragState'
import AddSiteCard from './AddSiteCard.vue'
import Draggable from 'vuedraggable'
import ContextMenu from '@imengyu/vue3-context-menu'
import { h, computed } from 'vue'
import Icon from '~/components/Icon.vue'

const { runAutoLogin, autoOpenLogin, isViewingAsPublic } = useAuth()
const { t } = useI18n()

const props = defineProps<{
  categoryName: string
  categoryId: string
  sites: Site[]
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
  isSearching?: boolean  // 是否正在搜索
  hideAddButton?: boolean  // 是否隐藏添加按钮
  eagerIcon?: boolean  // 图标是否随 SSR 直出（仅首屏分类开启）
}>()

const { getSetting, setSetting, setting } = useCategorySettings(props.categoryId)


onMounted(() => {
  setTimeout(() => {
    // runAutoLogin()
    // loadedData()
  }, 1000)
})

const emit = defineEmits<{
  addSite: [categoryId: string]
  editSite: [siteId: string]
  deleteSite: [siteId: string]
  cloneSite: [site: Site]
  reorderSites: [categoryId: string, sites: typeof props.sites]
  dropCrossCategory: [draggedSiteId: string, sourceCategoryId: string | null, targetCategoryId: string, targetSiteId: string]
  moveToCategory: [siteId: string, targetCategoryId: string | null]
}>()

// 使用全局拖拽状态
const { setDragState, clearDragState, getDragState } = useDragState()


// 分类标题拖拽悬停状态
const isCategoryDragOver = ref(false)

// 网格容器拖拽悬停状态
const isGridDragOver = ref(false)

const viewMode = computed({
  get: () => setting.value.viewMode || 'normal',
  set: (value) => setSetting('viewMode', value),
})
const titleBarVisible = computed({
  get: () => {
    // 搜索时强制显示标题栏
    if (props.isSearching) return true
    return setting.value.titleVisible ?? true
  },
  set: (value) => setSetting('titleVisible', value),
})

// 切换视图模式
const toggleViewMode = () => {
  const newMode: 'normal' | 'compact' = viewMode.value === 'normal' ? 'compact' : 'normal'
  viewMode.value = newMode
}

// 切换标题栏可见性
const toggleTitleBar = () => {
  titleBarVisible.value = !titleBarVisible.value
}

const categoryMenuItems = computed(() => [
  {
    label: t('category.showTitleBar'),
    divided: true,
    icon: () => h(Icon, { icon: 'mdi:eye' }),
    onClick: () => toggleTitleBar()
  },
  {
    label: t('common.addSite'),
    icon: () => h(Icon, { icon: 'mdi:plus' }),
    onClick: () => handleAddSite(props.categoryId),
    hidden: props.hideAddButton,
  },
  {
    label: viewMode.value === 'normal' ? t('common.switchToCompact') : t('common.switchToNormal'),
    icon: () => h(Icon, { icon: viewMode.value === 'normal' ? 'mdi:view-list' : 'mdi:view-grid' }),
    onClick: () => toggleViewMode()
  }
])

// 分类区域的右键菜单（标题栏隐藏时生效）
const handleCategoryContextMenu = (e: MouseEvent) => {
  // 搜索时禁用右键菜单
  if (props.isSearching) return
  
  // if (titleBarVisible.value) return
  // 如果点击来自站点卡片或添加站点卡片，不拦截
  const target = e.target as HTMLElement
  if (target.closest('.site-card') || target.closest('.add-site-card')) {
    return
  }
  
  e.preventDefault()
  
  const currentTheme = document.documentElement.getAttribute('data-theme')
  const menuTheme = currentTheme === 'dark' ? 'yunji-dark' : 'default'
  
  ContextMenu.showContextMenu({
    x: e.x,
    y: e.y,
    theme: menuTheme,
    items: [
      ...categoryMenuItems.value
    ]
  })
}

// Draggable 开始拖拽
const handleDragStart = (evt: any) => {
  const siteId = evt.item.getAttribute('data-id')
  setDragState(siteId, props.categoryId)
}

// Draggable 结束拖拽
const handleDragEnd = (evt: any) => {
  // 清除全局拖拽状态
  clearDragState()
}

// Draggable 更新排序（同分类内）
const handleUpdate = (evt: any) => {
  // vuedraggable 已经更新了数组顺序，直接触发事件
  autoOpenLogin().then(() => emit('reorderSites', props.categoryId, props.sites))
}

// Draggable 从其他列表添加项目（跨分类拖拽）
const handleAddFromOtherList = (evt: any) => {
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  console.log('[跨分类拖拽]', {
    draggedSiteId,
    draggedSourceCategoryId,
    categoryId: props.categoryId,
    sites: props.sites,
    sitesLength: props.sites.length,
  })
  
  if (!draggedSiteId) return
  


  // 获取新位置的索引（注意：此时元素已经被添加到数组中）
  const newIndex = evt.newIndex
  
  // 计算目标站点ID
  // 策略：找到新位置后面的那个站点，表示要插入到它之前
  let targetSiteId: string
  
  if (props.sites.length === 1) {
    // 只有一个元素（刚拖入的），说明是空分类
    targetSiteId = '__append_to_end__'
  } else if (newIndex === 0) {
    // 插入到第一个位置，targetSiteId 是原来的第一个站点（现在是第二个）
    targetSiteId = props.sites[1]?.id || '__append_to_end__'
  } else if (newIndex >= props.sites.length - 1) {
    // 插入到最后或超出范围
    targetSiteId = '__append_to_end__'
  } else {
    // 插入到中间，targetSiteId 是新位置后面的那个站点
    targetSiteId = props.sites[newIndex + 1]?.id || '__append_to_end__'
  }
  
  console.log('[跨分类拖拽]', {
    draggedSiteId,
    sourceCategoryId: draggedSourceCategoryId,
    targetCategoryId: props.categoryId,
    newIndex,
    sitesLength: props.sites.length,
    targetSiteId,
    sites: props.sites.map(s => ({ id: s.id, name: s.name }))
  })
  
  // 通知父组件处理跨分类拖拽
  autoOpenLogin().then(() => emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, targetSiteId))
  
  clearDragState()
}

// 处理拖拽经过网格容器
const handleDragOverEmpty = (e: DragEvent) => {
  e.preventDefault()
  // 不阻止冒泡，让子元素可以拦截
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  // 只有跨分类拖拽时才显示反馈
  if (draggedSiteId && draggedSourceCategoryId !== props.categoryId) {
    isGridDragOver.value = true
  }
}

// 处理拖拽离开网格容器（检查是否真的离开了）
const handleGridDragLeave = (e: DragEvent) => {
  // 使用 relatedTarget 检查是否移动到子元素
  const relatedTarget = e.relatedTarget as HTMLElement
  
  // 如果移动到了子元素（站点卡片），不清除状态
  if (relatedTarget && (relatedTarget.closest('.site-card') || relatedTarget.closest('.add-site-card'))) {
    return
  }
  
  // 只有当真正离开容器时才清除状态
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = e.clientX
  const y = e.clientY
  
  if (x <= rect.left || x >= rect.right || y <= rect.top || y >= rect.bottom) {
    isGridDragOver.value = false
  }
}

const appendToEndDrop = (e:DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
  isGridDragOver.value = false
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  if (!draggedSiteId) return
  
  // 检查是否是跨分类拖拽
  const isCrossCategory = draggedSourceCategoryId !== props.categoryId

  if (isCrossCategory) {
    // 跨分类拖拽到网格容器：添加到末尾
    autoOpenLogin().then(() => emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, '__append_to_end__'))
  }
  
  clearDragState()
}

// 处理在网格容器上放置
const handleGridDrop = (e: DragEvent) => {
  return appendToEndDrop(e);
}

// 处理拖拽结束（清除所有状态）
const handleDragEndGlobal = () => {
  isGridDragOver.value = false
  isCategoryDragOver.value = false
}

// 处理拖拽经过分类标题
const handleCategoryDragOver = (e: DragEvent) => {
  e.preventDefault()
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()

  // 只有跨分类拖拽时才显示反馈
  if (draggedSiteId && draggedSourceCategoryId !== props.categoryId) {
    isCategoryDragOver.value = true
  }
}

// 处理拖拽离开分类标题
const handleCategoryDragLeave = () => {
  isCategoryDragOver.value = false
}

// 处理在分类标题上放置
const handleCategoryDrop = (e: DragEvent) => {
  return appendToEndDrop(e)
}

// 包装 emit 事件以支持 autoLogin
const handleAddSite = async (categoryId: string) => {
  await autoOpenLogin();
  emit('addSite', categoryId)
}

const handleEditSite = async (siteId: string) => {
  await autoOpenLogin();
  emit('editSite', siteId)
}

const handleDeleteSite = async (siteId: string) => {
  await autoOpenLogin();
  emit('deleteSite', siteId)
}

const handleCloneSite = async (site: Site) => {
  await autoOpenLogin();
  emit('cloneSite', site)
}

const handleMoveToCategory = async (siteId: string, targetCategoryId: string | null) => {
  await autoOpenLogin();
  emit('moveToCategory', siteId, targetCategoryId)
}
</script>

<template>
  <div class="category-section" :class="{ 'title-hidden': !titleBarVisible }" @dragend="handleDragEndGlobal" @contextmenu="handleCategoryContextMenu">
    <div 
      v-show="titleBarVisible"
      class="category-title"
      :class="{ 'drag-over-category': isCategoryDragOver }"
      @dragover="handleCategoryDragOver"
      @dragleave="handleCategoryDragLeave"
      @drop="handleCategoryDrop"
    >
      <span>{{ categoryName }} ({{ sites.length }})</span>
      <div class="category-actions">
        <button 
          class="title-toggle-btn"
          @click="toggleTitleBar"
          :title="t('category.hideTitleBar')"
        >
          <Icon icon="mdi:eye-off-outline" :width="16" :height="16" />
        </button>
        <button 
          class="view-toggle-btn" 
          @click="toggleViewMode" 
          :title="viewMode === 'normal' ? t('common.switchToCompact') : t('common.switchToNormal')"
        >
          <Icon v-if="viewMode === 'normal'" icon="mdi:view-grid" :width="16" :height="16" />
          <Icon v-else icon="mdi:view-list" :width="16" :height="16" />
        </button>
        <button 
          v-if="!hideAddButton"
          class="add-cat-btn" 
          @click="handleAddSite(categoryId)" 
          :title="t('category.addSiteInCategory', { name: categoryName })"
        >
          <Icon icon="mdi:plus" :width="16" :height="16" />
        </button>
      </div>
    </div>
    <Draggable
      v-if="sites.length > 0"
      :list="sites"
      :class="['sites-grid', {'compact': viewMode === 'compact', 'normal': viewMode === 'normal'}, { 'grid-drag-over': isGridDragOver }]"
      item-key="id"
      @start="handleDragStart"
      @end="handleDragEnd"
      @update="handleUpdate"
      @add="handleAddFromOtherList"
      :animation="200"
      :ghost-class="'dragging'"
      :group="isSearching ? '' : 'sites'"
      :disabled="isSearching || isViewingAsPublic"
      :delay="200"
      :delay-on-touch-only="true"
      :touch-start-threshold="20"
    >
      <template #item="{ element: site, index }">
        <SiteCard
          :site="site"
          :current-env-id="currentEnvId"
          :environments="environments"
          :categories="categories"
          :view-mode="viewMode"
          :category-menu-items="!titleBarVisible ? categoryMenuItems : undefined"
          :eager-icon="eagerIcon && index < 24"
          @edit="handleEditSite"
          @delete="handleDeleteSite"
          @clone="handleCloneSite"
          @move-to-category="handleMoveToCategory"
        />
      </template>
    </Draggable>
    <!-- 空分类时显示添加卡片 -->
    <div 
      v-else-if="!hideAddButton"
      :class="['sites-grid', viewMode, 'empty-category', { 'grid-drag-over': isGridDragOver }]"
      @dragover="handleDragOverEmpty"
      @dragleave="handleGridDragLeave"
      @drop="handleGridDrop"
    >
      <AddSiteCard
        :category-name="categoryName"
        :view-mode="viewMode"
        @click="handleAddSite(categoryId)"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 样式已在 main.scss 中定义 */
</style>

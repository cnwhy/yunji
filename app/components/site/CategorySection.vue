<script setup lang="ts">
import type { Site, Category, Environment } from '~/types/database'
import { useDragState } from '~/composables/useDragState'
import AddSiteCard from './AddSiteCard.vue'

const props = defineProps<{
  categoryName: string
  categoryId: string
  sites: Site[]
  currentEnvId: string | null
  environments?: Environment[]
  categories?: Category[]
}>()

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
const dragOverSiteId = ref<string | null>(null)  // 当前悬停的站点ID

// 视图模式状态 - 使用 localStorage 持久化
const viewMode = ref<'normal' | 'compact'>('normal')

// 分类标题拖拽悬停状态
const isCategoryDragOver = ref(false)

// 网格容器拖拽悬停状态
const isGridDragOver = ref(false)

// 从 localStorage 加载视图模式
onMounted(() => {
  const savedMode = localStorage.getItem(`category-view-mode-${props.categoryId}`)
  if (savedMode === 'compact' || savedMode === 'normal') {
    viewMode.value = savedMode
  }
})

// 切换视图模式
const toggleViewMode = () => {
  viewMode.value = viewMode.value === 'normal' ? 'compact' : 'normal'
  localStorage.setItem(`category-view-mode-${props.categoryId}`, viewMode.value)
}

// 处理拖拽开始
const handleDragStart = (e: DragEvent, id: string, categoryId: string | null) => {
  setDragState(id, categoryId)
}

// 处理拖拽经过
const handleDragOver = (e: DragEvent, siteId: string) => {
  e.preventDefault()
  dragOverSiteId.value = siteId  // 设置当前悬停的站点
}

// 处理拖拽离开
const handleDragLeave = () => {
  dragOverSiteId.value = null  // 清除悬停状态
}

// 处理放置
const handleDrop = (e: DragEvent, targetId: string) => {
  e.preventDefault()
  dragOverSiteId.value = null  // 清除悬停状态
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  if (!draggedSiteId || draggedSiteId === targetId) {
    return
  }
  
  // 检查是否是跨分类拖拽
  const isCrossCategory = draggedSourceCategoryId !== props.categoryId
  
  if (isCrossCategory) {
    // 跨分类拖拽：通知父组件处理
    emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, targetId)
  } else {
    // 同分类内拖拽：重新排序
    const sites = [...props.sites]
    const fromIndex = sites.findIndex(s => s.id === draggedSiteId)
    const toIndex = sites.findIndex(s => s.id === targetId)
    
    if (fromIndex === -1 || toIndex === -1) return
    
    // 移动元素
    const [moved] = sites.splice(fromIndex, 1)
    if (moved) {
      sites.splice(toIndex, 0, moved)
    }
    
    // 触发重排序事件
    emit('reorderSites', props.categoryId, sites)
  }
  
  clearDragState()
}

// 处理拖拽结束
const handleDragEnd = () => {
  // 不在这里清空，让 handleDrop 来处理
  dragOverSiteId.value = null  // 清除悬停状态
}

// 处理在空分类区域放置
const handleDropOnEmpty = (e: DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  if (!draggedSiteId) return
  
  // 检查是否是跨分类拖拽
  const isCrossCategory = draggedSourceCategoryId !== props.categoryId
  
  if (isCrossCategory) {
    // 跨分类拖拽到空分类：添加到末尾
    // 使用一个特殊的 targetId 表示添加到末尾
    emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, '__append_to_end__')
  }
  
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

// 处理在网格容器上放置
const handleGridDrop = (e: DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
  isGridDragOver.value = false
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  if (!draggedSiteId) return
  
  // 检查是否是跨分类拖拽
  const isCrossCategory = draggedSourceCategoryId !== props.categoryId
  
  if (isCrossCategory) {
    // 跨分类拖拽到网格容器：添加到末尾
    emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, '__append_to_end__')
  }
  
  clearDragState()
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
  e.preventDefault()
  e.stopPropagation()
  isCategoryDragOver.value = false
  
  const { draggedSiteId, draggedSourceCategoryId } = getDragState()
  
  if (!draggedSiteId) return
  
  // 检查是否是跨分类拖拽
  const isCrossCategory = draggedSourceCategoryId !== props.categoryId
  
  if (isCrossCategory) {
    // 跨分类拖拽到分类标题：添加到末尾
    emit('dropCrossCategory', draggedSiteId, draggedSourceCategoryId, props.categoryId, '__append_to_end__')
  }
  
  clearDragState()
}
</script>

<template>
  <div class="category-section" @dragend="handleDragEndGlobal">
    <div 
      class="category-title"
      :class="{ 'drag-over-category': isCategoryDragOver }"
      @dragover="handleCategoryDragOver"
      @dragleave="handleCategoryDragLeave"
      @drop="handleCategoryDrop"
    >
      <span>{{ categoryName }} ({{ sites.length }})</span>
      <div class="category-actions">
        <button 
          class="view-toggle-btn" 
          @click="toggleViewMode" 
          :title="viewMode === 'normal' ? '切换到紧凑视图' : '切换到普通视图'"
        >
          <svg v-if="viewMode === 'normal'" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="7"></rect>
            <rect x="14" y="3" width="7" height="7"></rect>
            <rect x="14" y="14" width="7" height="7"></rect>
            <rect x="3" y="14" width="7" height="7"></rect>
          </svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="8" y1="6" x2="21" y2="6"></line>
            <line x1="8" y1="12" x2="21" y2="12"></line>
            <line x1="8" y1="18" x2="21" y2="18"></line>
            <line x1="3" y1="6" x2="3.01" y2="6"></line>
            <line x1="3" y1="12" x2="3.01" y2="12"></line>
            <line x1="3" y1="18" x2="3.01" y2="18"></line>
          </svg>
        </button>
        <button 
          class="add-cat-btn" 
          @click="emit('addSite', categoryId)" 
          :title="`在 ${categoryName} 分类中添加`"
        >
          +
        </button>
      </div>
    </div>
    <div 
      :class="['sites-grid', viewMode, { 'grid-drag-over': isGridDragOver }]"
      @dragover="handleDragOverEmpty"
      @dragleave="handleGridDragLeave"
      @drop="handleGridDrop"
    >
      <!-- 空分类时显示添加卡片 -->
      <AddSiteCard
        v-if="sites.length === 0"
        :category-name="categoryName"
        :view-mode="viewMode"
        @click="emit('addSite', categoryId)"
      />
      
      <SiteCard
        v-for="site in sites"
        :key="site.id"
        :site="site"
        :current-env-id="currentEnvId"
        :environments="environments"
        :categories="categories"
        :view-mode="viewMode"
        :class="{ 'drag-over': dragOverSiteId === site.id }"
        @drag-enter-site="isGridDragOver = false"
        @edit="(id) => emit('editSite', id)"
        @delete="(id) => emit('deleteSite', id)"
        @clone="(site) => emit('cloneSite', site)"
        @drag-start="(e, id, catId) => handleDragStart(e, id, catId)"
        @drag-over="(e) => handleDragOver(e, site.id)"
        @drag-leave="handleDragLeave"
        @drop="(e) => handleDrop(e, site.id)"
        @drag-end="handleDragEnd"
        @move-to-category="(siteId, targetCatId) => emit('moveToCategory', siteId, targetCatId)"
      />
    </div>
  </div>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import ColorPicker from './ColorPicker.vue'
import Dialog from './Dialog.vue'
import { useTheme } from '~/composables/useTheme'
import { useToast } from '~/composables/useToast'
import { useIconifyApi } from '~/composables/useIconifyApi'

const props = defineProps<{
  modelValue: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

// 获取 Iconify API 配置
const { iconifyApiUrl } = useIconifyApi()

// 获取主题
const { theme } = useTheme()
const { showToast } = useToast()
const { t } = useI18n()

// 根据主题计算默认图标颜色
const defaultIconColor = computed(() => {
  return theme.value === 'dark' ? '#e5e7eb' : '#374151'
})

// 获取图标颜色（根据选中状态和主题）
function getIconColor(iconName: string): string {
  // 如果图标被临时选中且有自定义颜色，使用自定义颜色
  if (tempIconName.value === iconName && tempColor.value) {
    return tempColor.value
  }
  // 否则使用主题默认颜色
  return defaultIconColor.value
}

// 颜色选项
const colorOptions = computed(() => [
  { value: '', name: t('iconifyPicker.colorDefault') },
  { value: '#3B82F6', name: t('iconifyPicker.colorBlue') },
  { value: '#EF4444', name: t('iconifyPicker.colorRed') },
  { value: '#10B981', name: t('iconifyPicker.colorGreen') },
  { value: '#F59E0B', name: t('iconifyPicker.colorYellow') },
  { value: '#8B5CF6', name: t('iconifyPicker.colorPurple') },
  { value: '#EC4899', name: t('iconifyPicker.colorPink') },
  { value: '#06B6D4', name: t('iconifyPicker.colorCyan') },
  { value: '#F97316', name: t('iconifyPicker.colorOrange') },
  { value: '#6B7280', name: t('iconifyPicker.colorGray') },
  { value: '#000000', name: t('iconifyPicker.colorBlack') },
  { value: '#FFFFFF', name: t('iconifyPicker.colorWhite') },
])

// 解析当前值
const currentIconName = ref('')
const currentColor = ref('')

watch(() => props.modelValue, (val) => {
  parseValue(val)
}, { immediate: true })

function parseValue(value: string) {
  if (!value) {
    currentIconName.value = ''
    currentColor.value = ''
    return
  }
  
  if (value.startsWith('data:') || value.startsWith('http')) {
    currentIconName.value = ''
    currentColor.value = ''
    return
  }
  
  const parts = value.split(':')
  if (parts.length >= 2) {
    currentIconName.value = parts.slice(0, 2).join(':')
    currentColor.value = parts[2] || ''
  } else {
    currentIconName.value = value
    currentColor.value = ''
  }
}

// 搜索相关
const searchQuery = ref('')
const searchResults = ref<Array<{ prefix: string; name: string; fullIcon: string }>>([])
const isSearching = ref(false)
const selectedCollection = ref<string>('')
const totalResults = ref(0)

// 分页相关
const currentPage = ref(1)
const pageSize = 64 // 每页显示数量

// 图标集合列表
const collections = ref<Array<{ id: string; name: string; total: number }>>([])
const isLoadingCollections = ref(false)

// 加载图标集合
async function loadCollections() {
  if (collections.value.length > 0) return
  
  isLoadingCollections.value = true
  try {
    const response = await fetch(`${iconifyApiUrl.value}/collections`)
    const data = await response.json()
    
    // 转换为数组并排序（按图标数量）
    collections.value = Object.entries(data)
      .map(([id, info]: [string, any]) => ({
        id,
        name: info.name || id,
        total: info.total || 0
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 50) // 只取前50个最常用的
  } catch (error) {
    console.error('加载图标集合失败:', error)
  } finally {
    isLoadingCollections.value = false
  }
}

// 防抖搜索
let searchTimeout: NodeJS.Timeout | null = null

watch(searchQuery, (newQuery) => {
  if (searchTimeout) {
    clearTimeout(searchTimeout)
  }
  
  // 重置分页
  currentPage.value = 1
  
  if (!newQuery || newQuery.trim().length < 2) {
    searchResults.value = []
    totalResults.value = 0
    return
  }
  
  searchTimeout = setTimeout(() => {
    performSearch(newQuery.trim(), 1)
  }, 300)
})

// 执行搜索
async function performSearch(query: string, page: number = 1, append: boolean = false) {
  isSearching.value = true
  if (page === 1) {
    currentPage.value = 1
  }
  
  try {
    const start = (page - 1) * pageSize
    // limit 应该是累计值，但最大不超过 999
    const cumulativeLimit = Math.min(page * pageSize, 999)
    let url = `${iconifyApiUrl.value}/search?query=${encodeURIComponent(query)}&limit=${cumulativeLimit}&start=${start}`
    
    // 如果选择了特定集合，添加集合过滤
    if (selectedCollection.value) {
      url += `&prefix=${selectedCollection.value}`
    }
    
    const response = await fetch(url)
    
    // 检查 HTTP 状态码
    if (!response.ok) {
      throw new Error(t('errors.iconifyApiFailed', { status: response.status, statusText: response.statusText }))
    }
    
    const data = await response.json()
    
    // 解析搜索结果
    if (data.icons && Array.isArray(data.icons)) {
      const newIcons = data.icons.map((iconStr: string) => {
        const [prefix, ...nameParts] = iconStr.split(':')
        return {
          prefix,
          name: nameParts.join(':'),
          fullIcon: iconStr
        }
      })
      
      // 如果是追加模式，将新数据添加到现有结果后面
      if (append && page > 1) {
        searchResults.value = [...searchResults.value, ...newIcons]
      } else {
        searchResults.value = newIcons
      }
      
      totalResults.value = data.total || 0
      currentPage.value = page
      
      // 根据 API 文档：如果 total < limit，说明已是最后一页
      hasMoreResults.value = data.total >= data.limit
    } else {
      if (!append) {
        searchResults.value = []
      }
      totalResults.value = 0
    }
  } catch (error) {
    console.error('搜索图标失败:', error)
    
    // 显示错误提示
    const errorMessage = error instanceof Error ? error.message : t('iconifyPicker.searchFailed')
    showToast(errorMessage, true, 3000)
    
    if (!append) {
      searchResults.value = []
    }
    totalResults.value = 0
    hasMoreResults.value = false
  } finally {
    isSearching.value = false
  }
}

// 选择图标（只更新临时状态）
function selectIcon(iconName: string) {
  tempIconName.value = iconName
}

// 选择颜色（只更新临时状态）
function selectColor(color: string) {
  tempColor.value = color
}

// 更新值
function updateValue() {
  if (!currentIconName.value) {
    emit('update:modelValue', '')
    return
  }
  
  const value = currentColor.value 
    ? `${currentIconName.value}:${currentColor.value}`
    : currentIconName.value
  
  emit('update:modelValue', value)
}

// 清除选择
function clearSelection() {
  currentIconName.value = ''
  currentColor.value = ''
  searchQuery.value = ''
  searchResults.value = []
  currentPage.value = 1
  totalResults.value = 0
  emit('update:modelValue', '')
}

// 分页相关
const totalPages = computed(() => Math.ceil(totalResults.value / pageSize))
const isLoadingMore = ref(false)
const hasMoreResults = ref(false) // 是否还有更多结果

function goToPage(page: number) {
  if (page < 1 || page > totalPages.value || page === currentPage.value) return
  performSearch(searchQuery.value, page)
}

function nextPage() {
  if (currentPage.value < totalPages.value) {
    goToPage(currentPage.value + 1)
  }
}

function prevPage() {
  if (currentPage.value > 1) {
    goToPage(currentPage.value - 1)
  }
}

// 无限滚动加载
async function loadMore() {
  if (isLoadingMore.value || !hasMoreResults.value) return
  
  // 检查是否已达到 limit 最大值（999）
  const nextPageNum = currentPage.value + 1
  const nextLimit = nextPageNum * pageSize
  if (nextLimit > 999) {
    showToast(t('iconifyPicker.maxResults'), false, 2000)
    hasMoreResults.value = false
    return
  }
  
  isLoadingMore.value = true
  await performSearch(searchQuery.value, nextPageNum, true)
  isLoadingMore.value = false
  
  // 如果加载后没有更多结果，显示提示
  if (!hasMoreResults.value && searchResults.value.length > 0) {
    showToast(t('iconifyPicker.allLoaded'), false, 2000)
  }
}

// 处理滚动事件
function handleScroll(event: Event) {
  const target = event.target as HTMLElement
  const scrollTop = target.scrollTop
  const scrollHeight = target.scrollHeight
  const clientHeight = target.clientHeight
  
  // 当滚动到距离底部 100px 时触发加载
  if (scrollHeight - scrollTop - clientHeight < 100) {
    loadMore()
  }
}

// 控制模态框显示
const isOpen = ref(false)

// 临时状态（用于对话框内的选择）
const tempIconName = ref('')
const tempColor = ref('')

// 保存打开对话框前的原始状态（用于取消时恢复）
const originalIconName = ref('')
const originalColor = ref('')

function openModal() {
  // 打开时保存当前值到临时状态和原始状态
  originalIconName.value = currentIconName.value
  originalColor.value = currentColor.value
  tempIconName.value = currentIconName.value
  tempColor.value = currentColor.value
  isOpen.value = true
  loadCollections()
}

function closeModal() {
  isOpen.value = false
}

// 取消选择：恢复为打开前的原始状态
function cancelSelection() {
  currentIconName.value = originalIconName.value
  currentColor.value = originalColor.value
  updateValue()
  closeModal()
}

// 确定选择：将临时状态应用到当前状态
function confirmSelection() {
  currentIconName.value = tempIconName.value
  currentColor.value = tempColor.value
  updateValue()
  closeModal()
}

// 热门图标集合（预设一些常用的）
const popularCollections = ['mdi', 'fa', 'bi', 'ri', 'tabler', 'heroicons', 'carbon', 'ph', 'lucide']
</script>

<template>
  <!-- 触发器插槽 -->
  <slot name="trigger" :open-modal="openModal">
    <button @click="openModal" class="iconify-picker-trigger" type="button">
      <!-- 对话框打开时显示临时选择，关闭时显示已保存的值 -->
      <Icon v-if="isOpen ? tempIconName : currentIconName" 
            :icon="isOpen ? tempIconName : currentIconName" 
            :width="20" 
            :height="20" 
            :style="{ color: (isOpen ? tempColor : currentColor) || undefined }" />
      <span v-else>{{ t('iconifyPicker.selectIcon') }}</span>
    </button>
  </slot>

  <!-- 使用 Dialog 组件 -->
  <Dialog 
    :model-value="isOpen" 
    @update:model-value="isOpen = $event"
    :title="t('iconifyPicker.title')"
    :max-width="'600px'"
    :height="'600px'"
    :max-height="'90vh'"
    :scrollable="false"
  >
    <!-- Flex 容器包裹所有内容 -->
    <div class="picker-content">
      <!-- 顶部工具栏：颜色 + 搜索 + 集合 -->
      <div class="picker-toolbar">
        <!-- 颜色选择器（始终显示） -->
        <div class="color-section-inline">
          <ColorPicker 
            :model-value="tempColor"
            :color-options="colorOptions"
            @update:model-value="selectColor"
          />
        </div>

        <!-- 搜索框 -->
        <div class="search-section">
          <input 
            v-model="searchQuery"
            type="text"
            :placeholder="t('iconifyPicker.searchPlaceholder')"
            class="picker-search"
            autofocus
          />
          <button 
            v-if="currentIconName"
            @click="clearSelection"
            class="btn-clear"
            :title="t('iconifyPicker.clearSelection')"
          >
            ✕
          </button>
        </div>

        <!-- 集合过滤器 -->
        <div class="collection-filter-inline">
          <select 
            v-model="selectedCollection"
            class="collection-select"
            @change="performSearch(searchQuery)"
          >
            <option value="">{{ t('iconifyPicker.all') }}</option>
            <option 
              v-for="col in collections" 
              :key="col.id" 
              :value="col.id"
            >
              {{ col.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- 搜索结果 -->
      <div class="icons-container" @scroll="handleScroll">
      <div v-if="searchQuery && searchResults.length === 0" class="empty-state">
        {{ t('iconifyPicker.noMatch') }}
      </div>
      
      <div v-else-if="!searchQuery" class="popular-section">
        <!-- <div class="section-title">热门图标集合</div>
        <div class="collection-grid">
          <button
            v-for="prefix in popularCollections"
            :key="prefix"
            @click="selectedCollection = prefix; searchQuery = prefix; performSearch(prefix)"
            class="collection-btn"
          >
            <span class="collection-prefix">{{ prefix }}</span>
          </button>
        </div> -->
        <div class="hint-text">{{ t('iconifyPicker.hint') }}</div>
      </div>
      
      <div v-else class="results-section">
        <div class="section-title">
          {{ t('iconifyPicker.results', { count: searchResults.length }) }}
        </div>
        <div class="icon-grid">
          <button
            v-for="icon in searchResults"
            :key="icon.fullIcon"
            @click="selectIcon(icon.fullIcon)"
            class="icon-btn"
            :class="{ selected: tempIconName === icon.fullIcon }"
            :title="icon.fullIcon"
          >
            <Icon 
              :icon="icon.fullIcon" 
              :style="{ color: getIconColor(icon.fullIcon) }" 
            />
          </button>
        </div>
        
        <!-- 加载更多提示 -->
        <div v-if="isLoadingMore" class="loading-more">
          <Icon icon="mdi:loading" :width="20" :height="20" class="animate-spin" />
          <span>{{ t('iconifyPicker.loadingMore') }}</span>
        </div>
      </div>
    </div>
    </div>
    <!-- 底部按钮 -->
    <template #footer>
      <div class="dialog-footer-buttons">
        <button @click="cancelSelection" class="btn-cancel">{{ t('common.cancel') }}</button>
        <button @click="confirmSelection" class="btn-confirm">{{ t('iconifyPicker.confirm') }}</button>
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
/* Flex 容器包裹所有内容 */
.picker-content {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.iconify-picker-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: var(--text);

  &:hover {
    border-color: var(--primary);
  }
}

/* 顶部工具栏 */
.picker-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  flex-shrink: 0;
  align-items: center;
}

/* 颜色选择器（内联） */
.color-section-inline {
  flex-shrink: 0;
}

/* 搜索区域 */
.search-section {
  flex: 1;
  display: flex;
  gap: 8px;
  min-width: 0;
}

.picker-search {
  flex: 1;
  padding: 6px 12px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  font-size: 0.9em;
  min-width: 0;

  &:focus {
    outline: none;
    border-color: var(--primary);
  }
}

.btn-clear {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-light);
  font-size: 1.2em;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;

  &:hover {
    background: var(--bg-hover);
    color: var(--text);
    transform: scale(1.1);
  }
}

.collection-filter-inline {
  flex-shrink: 0;
}

.collection-select {
  width: 100%;
  padding: 6px 10px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  font-size: 0.85em;
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: var(--primary);
  }
}

.icons-container {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 3px;
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 48px 24px;
  color: var(--text-light);
  font-size: 0.9em;
  flex-shrink: 0;
}

.popular-section {
  padding: 16px 0;
}

.section-title {
  font-size: 0.85em;
  color: var(--text-light);
  margin-bottom: 12px;
  font-weight: 500;
}

.collection-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}

.collection-btn {
  padding: 8px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  text-align: center;

  &:hover {
    background: var(--bg-hover);
    border-color: var(--primary);
  }
}

.collection-prefix {
  font-size: 0.85em;
  font-weight: 500;
  color: var(--text);
}

.hint-text {
  font-size: 0.8em;
  color: var(--text-light);
  text-align: center;
  margin-top: 8px;
}

.results-section {
  padding: 8px 0;
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 6px;

  /* 平板端：6列 */
  @media (max-width: 768px) {
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
  }

  /* 手机端：4列 */
  @media (max-width: 480px) {
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
}

.icon-btn {
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
  border: 2px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  padding: 15%;

  :deep(svg),
  :deep(iconify-icon) {
    width: 70% !important;
    height: 70% !important;
  }

  &:hover {
    background: var(--bg-hover);
    border-color: var(--primary);
    transform: scale(1.05);
  }

  &.selected {
    border-color: var(--primary);
    background: var(--bg-hover);
  }
}

/* 加载更多提示 */
.loading-more,
.no-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px 0;
  color: var(--text-light);
  font-size: 0.9em;
}

.animate-spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .picker-toolbar {
    gap: 6px;
    margin-bottom: 8px;
  }
  
  .picker-search {
    padding: 8px 10px;
    font-size: 0.95em;
  }
  
  .btn-clear {
    width: 36px;
    height: 36px;
  }
  
  .collection-select {
    padding: 8px 10px;
    font-size: 0.9em;
  }
  
  .icon-btn {
    padding: 6px;
  }
}

/* 小屏手机优化 */
@media (max-width: 480px) {
  .picker-toolbar {
    flex-wrap: wrap;
  }
  
  .search-section {
    order: 3;
    width: 100%;
    margin-top: 4px;
  }
  
  .color-section-inline {
    order: 1;
  }
  
  .collection-filter-inline {
    order: 2;
    flex: 1;
  }
}

/* 底部按钮样式 */
.dialog-footer-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

.btn-cancel,
.btn-confirm {
  padding: 8px 20px;
  border-radius: 6px;
  font-size: 0.95em;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid var(--border);
}

.btn-cancel {
  background: transparent;
  color: var(--text);

  &:hover {
    background: var(--bg-hover);
  }
}

.btn-confirm {
  background: var(--primary);
  color: white;
  border-color: var(--primary);

  &:hover {
    opacity: 0.9;
    transform: translateY(-1px);
  }
}
</style>

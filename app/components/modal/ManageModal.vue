<script setup lang="ts">
import type { Category, Environment } from '~/types/database'
import { DataService } from '~/services/dataService'
import { useDataExport } from '~/composables/useDataExport'
import ColorPicker from '~/components/common/ColorPicker.vue'

const props = defineProps<{
  modelValue: boolean
  categories: Category[]
  environments: Environment[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const appStore = useAppStore()
const { showToast } = useToast()
const { exportData, importData } = useDataExport()

// 文件输入引用
const fileInputRef = ref<HTMLInputElement | null>(null)

// 活动标签页
const activeTab = ref<'categories' | 'environments'>('categories')

// 新项目名称
const newItemName = ref('')
const newItemColor = ref('#ef4444') // 使用第一个预设颜色作为默认值

// 预设颜色选项（鲜亮且对比明显的颜色）
const colorOptions = [
  { value: '#ef4444', name: '红色' },
  { value: '#f59e0b', name: '琥珀色' },
  { value: '#84cc16', name: '青柠绿' },
  { value: '#06b6d4', name: '青色' },
  { value: '#3b82f6', name: '蓝色' },
  { value: '#8b5cf6', name: '紫色' },
  { value: '#ec4899', name: '粉色' },
  { value: '#f97316', name: '橙色' }
]

// 编辑状态
const editingId = ref<string | null>(null)
const editingName = ref('')
const editingColor = ref('#6366f1')

// 拖拽状态
let draggedItemId: string | null = null
let draggedItemType: 'category' | 'env' | null = null

// 关闭模态框
function handleClose() {
  emit('update:modelValue', false)
  resetForm()
}

// 重置表单
function resetForm() {
  newItemName.value = ''
  newItemColor.value = '#ef4444'
  editingId.value = null
  editingName.value = ''
  editingColor.value = '#ef4444'
}

// 点击遮罩层关闭
function handleOverlayClick(e: MouseEvent) {
  if (e.target === e.currentTarget) {
    handleClose()
  }
}

// ESC 键关闭
function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.modelValue) {
    handleClose()
  }
}

// 组件挂载时添加全局键盘监听
onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})

// 组件卸载时移除监听
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})

// 添加新项目
async function handleAddItem() {
  if (!newItemName.value.trim()) {
    showToast('请输入名称', true)
    return
  }

  try {
    const dataService = new DataService()
    const type = activeTab.value === 'categories' ? 'category' : 'env'
    
    // 计算排序值：找到当前最大的 sort_order，然后加 100
    const list = activeTab.value === 'categories' ? props.categories : props.environments
    const maxSortOrder = list.length > 0 
      ? Math.max(...list.map(item => item.sort_order))
      : 0
    const sortOrder = maxSortOrder + 100
    
    // 如果是环境，传递颜色参数
    if (type === 'env') {
      await dataService.createItem('env', newItemName.value, sortOrder, newItemColor.value)
    } else {
      await dataService.createItem('category', newItemName.value, sortOrder)
    }
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已添加')
    newItemName.value = ''
    newItemColor.value = '#ef4444'
  } catch (err: any) {
    showToast(err.message || '添加失败', true)
  }
}

// 开始重命名
function startRename(id: string, currentName: string, currentColor?: string) {
  editingId.value = id
  editingName.value = currentName
  // 如果颜色在预设选项中则使用，否则使用第一个预设颜色
  const foundColor = colorOptions.find(c => c.value === currentColor)
  editingColor.value = foundColor ? foundColor.value : '#ef4444'
}

// 保存重命名
async function saveRename(id: string) {
  if (!editingName.value.trim()) {
    showToast('名称不能为空', true)
    return
  }

  try {
    const dataService = new DataService()
    const type = activeTab.value === 'categories' ? 'category' : 'env'
    
    // 如果是环境，同时更新颜色
    if (type === 'env') {
      await dataService.updateEnvironment(id, editingName.value, editingColor.value)
    } else {
      await dataService.renameItem(type, id, editingName.value)
    }
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已更新')
    editingId.value = null
    editingName.value = ''
    editingColor.value = '#ef4444'
  } catch (err: any) {
    showToast(err.message || '更新失败', true)
  }
}

// 取消重命名
function cancelRename() {
  editingId.value = null
  editingName.value = ''
}

// 删除项目
async function handleDeleteItem(type: 'category' | 'env', id: string, name: string) {
  if (!confirm(`确定删除"${name}"？此操作不可恢复。`)) {
    return
  }

  try {
    const dataService = new DataService()
    await dataService.deleteItem(type, id)
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已删除')
  } catch (err: any) {
    showToast(err.message || '删除失败', true)
  }
}

// 拖拽处理
function handleDragStart(e: DragEvent, id: string, type: 'category' | 'env') {
  draggedItemId = id
  draggedItemType = type
  const target = e.target as HTMLElement
  target.classList.add('dragging')
}

function handleDragOver(e: DragEvent) {
  e.preventDefault()
}

async function handleDrop(e: DragEvent, targetId: string) {
  e.preventDefault()
  
  if (!draggedItemId || draggedItemId === targetId || !draggedItemType) return
  
  const list = draggedItemType === 'category' ? props.categories : props.environments
  const fromIndex = list.findIndex(item => item.id === draggedItemId)
  const toIndex = list.findIndex(item => item.id === targetId)
  
  if (fromIndex === -1 || toIndex === -1) return
  
  // 重新排序
  const items = [...list]
  const [moved] = items.splice(fromIndex, 1)
  if (moved) {
    items.splice(toIndex, 0, moved)
  }
  
  // 批量更新排序
  try {
    const dataService = new DataService()
    const table = draggedItemType === 'category' ? 'categories' : 'environments'
    await dataService.batchUpdateSortOrder(table, items)
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('排序已更新')
  } catch (err: any) {
    showToast(err.message || '排序失败', true)
  }
  
  draggedItemId = null
  draggedItemType = null
}

function handleDragEnd(e: DragEvent) {
  document.querySelectorAll('.dragging').forEach(el => {
    el.classList.remove('dragging')
  })
  draggedItemId = null
  draggedItemType = null
}

// 导出数据
async function handleExport() {
  await exportData()
}

// 触发文件选择
function triggerImport() {
  fileInputRef.value?.click()
}

// 处理文件选择
async function handleFileSelect(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  
  if (!file) return
  
  try {
    await importData(file)
    // 导入成功后关闭模态框
    handleClose()
  } catch (err) {
    // 错误已在 importData 中处理
  } finally {
    // 清空文件输入
    if (target) target.value = ''
  }
}
</script>

<template>
  <Teleport to="body">
    <div 
      class="modal-overlay" 
      :class="{ open: modelValue }"
      @click="handleOverlayClick"
    >
      <div class="modal">
        <h2>管理分类和环境</h2>
        
        <!-- 导入导出按钮 -->
        <div style="display: flex; gap: 8px; margin-bottom: 16px;">
          <button class="btn" @click="handleExport" style="flex: 1;">
            📤 导出数据
          </button>
          <button class="btn" @click="triggerImport" style="flex: 1;">
            📥 导入数据
          </button>
          <input 
            ref="fileInputRef"
            type="file" 
            accept=".json"
            style="display: none;"
            @change="handleFileSelect"
          >
        </div>
        
        <!-- 标签页切换 -->
        <div style="display: flex; gap: 8px; margin-bottom: 20px;">
          <button
            class="btn"
            :style="{
              background: activeTab === 'categories' ? 'var(--primary)' : 'var(--bg-input)',
              color: activeTab === 'categories' ? '#fff' : 'var(--text)'
            }"
            @click="activeTab = 'categories'"
          >
            分类 ({{ categories.length }})
          </button>
          <button
            class="btn"
            :style="{
              background: activeTab === 'environments' ? 'var(--primary)' : 'var(--bg-input)',
              color: activeTab === 'environments' ? '#fff' : 'var(--text)'
            }"
            @click="activeTab = 'environments'"
          >
            环境 ({{ environments.length }})
          </button>
        </div>

        <!-- 列表 -->
        <div class="manage-list">
          <!-- 分类列表 -->
          <template v-if="activeTab === 'categories'">
            <div 
              v-for="cat in categories" 
              :key="cat.id"
              class="manage-item"
              draggable="true"
              :data-id="cat.id"
              @dragstart="(e) => handleDragStart(e, cat.id, 'category')"
              @dragover="handleDragOver"
              @drop="(e) => handleDrop(e, cat.id)"
              @dragend="handleDragEnd"
            >
              <template v-if="editingId === cat.id">
                <input 
                  v-model="editingName" 
                  class="item-input" 
                  type="text"
                  @keyup.enter="saveRename(cat.id)"
                  @keyup.escape="cancelRename"
                  autofocus
                >
                <div class="item-actions" style="opacity: 1;">
                  <button class="action-btn" @click="saveRename(cat.id)" title="保存">✓</button>
                  <button class="action-btn" @click="cancelRename" title="取消">✕</button>
                </div>
              </template>
              <template v-else>
                <span class="item-name">{{ cat.name }}</span>
                <div class="item-actions">
                  <button class="action-btn" @click="startRename(cat.id, cat.name)" title="重命名">✎</button>
                  <button class="action-btn del" @click="handleDeleteItem('category', cat.id, cat.name)" title="删除">✕</button>
                </div>
              </template>
            </div>
          </template>

          <!-- 环境列表 -->
          <template v-else>
            <div 
              v-for="env in environments" 
              :key="env.id"
              class="manage-item"
              draggable="true"
              :data-id="env.id"
              @dragstart="(e) => handleDragStart(e, env.id, 'env')"
              @dragover="handleDragOver"
              @drop="(e) => handleDrop(e, env.id)"
              @dragend="handleDragEnd"
            >
              <template v-if="editingId === env.id">
                <div style="display: flex; gap: 8px; align-items: center; flex: 1;">
                  <!-- 颜色选择（放在左边） -->
                  <ColorPicker 
                    v-model="editingColor"
                    :color-options="colorOptions"
                  />
                  
                  <input 
                    v-model="editingName" 
                    class="item-input" 
                    type="text"
                    @keyup.enter="saveRename(env.id)"
                    @keyup.escape="cancelRename"
                    autofocus
                    style="flex: 1;"
                  >
                </div>
                <div class="item-actions" style="opacity: 1;">
                  <button class="action-btn" @click="saveRename(env.id)" title="保存">✓</button>
                  <button class="action-btn" @click="cancelRename" title="取消">✕</button>
                </div>
              </template>
              <template v-else>
                <span class="item-name">
                  <span :style="{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: env.color, marginRight: '8px' }"></span>
                  {{ env.name }}
                </span>
                <div class="item-actions">
                  <button class="action-btn" @click="startRename(env.id, env.name, env.color)" title="重命名">✎</button>
                  <button class="action-btn del" @click="handleDeleteItem('env', env.id, env.name)" title="删除">✕</button>
                </div>
              </template>
            </div>
          </template>
        </div>

        <!-- 添加新项目 -->
        <div class="form-row" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--border);">
          <label>添加新{{ activeTab === 'categories' ? '分类' : '环境' }}</label>
          <div style="display: flex; gap: 8px; align-items: center;">
            <!-- 环境颜色选择（放在左边） -->
            <ColorPicker 
              v-if="activeTab === 'environments'"
              v-model="newItemColor"
              :color-options="colorOptions"
            />
            
            <input 
              v-model="newItemName" 
              type="text" 
              :placeholder="`输入${activeTab === 'categories' ? '分类' : '环境'}名称`"
              @keyup.enter="handleAddItem"
              style="flex: 1;"
            >
            <button class="btn btn-primary" @click="handleAddItem">
              添加
            </button>
          </div>
        </div>

        <!-- 提示信息 -->
        <div style="font-size: 0.85rem; color: var(--text-light); margin-top: 12px;">
          💡 提示：拖动项目可以调整顺序
        </div>

        <!-- 关闭按钮 -->
        <div class="modal-actions">
          <button class="btn btn-primary" @click="handleClose">
            完成
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

<script setup lang="ts">
import type { Environment } from '~/types/database'
import { DataService } from '~/services/dataService'
import ColorPicker from '~/components/common/ColorPicker.vue'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'
import draggable from 'vuedraggable'
import Layout from './ManageContentLayout.vue'

const props = defineProps<{
  environments: Environment[]
}>()

const emit = defineEmits<{
  saved: []
}>()

const appStore = useAppStore()
const { showToast } = useToast()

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

const defColor: string = colorOptions[0]!.value

// 计算下一个应该使用的颜色
const getNextColor = () => {
  if (props.environments.length > 0) {
    const lastEnv = props.environments[props.environments.length - 1]
    if (lastEnv && lastEnv.color) {
      const lastIndex = colorOptions.findIndex(c => c.value === lastEnv.color)
      if (lastIndex !== -1) {
        const nextIndex = (lastIndex + 1) % colorOptions.length
        return colorOptions[nextIndex]?.value || defColor
      }
    }
  }
  return defColor
}

// 使用本地响应式数据
const localEnvironments = ref<Environment[]>([])

watch(() => props.environments, (newVal) => {
  localEnvironments.value = [...newVal]
}, { immediate: true, deep: true })

// vuedraggable 拖拽结束处理
async function onEnvDragEnd() {
  try {
    const dataService = new DataService()
    await dataService.batchUpdateSortOrder('environments', localEnvironments.value)
    await appStore.refreshData()
    showToast('环境排序已更新')
  } catch (err: any) {
    showToast(err.message || '排序失败', true)
  }
}

// 编辑状态
const editingId = ref<string | null>(null)
const editingName = ref('')
const editingColor = ref(defColor)

function startRename(id: string, currentName: string, currentColor?: string) {
  editingId.value = id
  editingName.value = currentName
  const foundColor = colorOptions.find(c => c.value === currentColor)
  editingColor.value = foundColor ? foundColor.value : defColor
}

async function saveRename(id: string) {
  if (!editingName.value.trim()) {
    showToast('名称不能为空', true)
    return
  }

  try {
    const dataService = new DataService()
    await dataService.updateEnvironment(id, editingName.value, editingColor.value)
    await appStore.refreshData()
    showToast('已更新')
    editingId.value = null
    editingName.value = ''
    editingColor.value = defColor
  } catch (err: any) {
    showToast(err.message || '更新失败', true)
  }
}

function cancelRename() {
  editingId.value = null
  editingName.value = ''
}

// 新项目名称和颜色
const newItemName = ref('')
const newItemColor = ref(defColor)

// 监听 environments 变化，更新默认颜色
watch(() => props.environments, () => {
  if (newItemName.value === '') {
    newItemColor.value = getNextColor()
  }
}, { deep: true })

async function handleAddItem() {
  if (!newItemName.value.trim()) {
    showToast('请输入环境名称', true)
    return
  }

  try {
    const dataService = new DataService()
    const list = props.environments
    const maxSortOrder = list.length > 0
      ? Math.max(...list.map(item => item.sort_order))
      : 0
    const sortOrder = maxSortOrder + 100

    await dataService.createItem('env', newItemName.value, sortOrder, newItemColor.value)
    await appStore.refreshData()

    showToast('已添加')
    newItemName.value = ''
    newItemColor.value = getNextColor()
    emit('saved')
  } catch (err: any) {
    showToast(err.message || '添加失败', true)
  }
}

// 删除项目
const deletingItem = ref<{ type: 'env'; id: string; name: string } | null>(null)
const showDeleteConfirm = ref(false)

const deleteConfirmMessage = computed(() => {
  return deletingItem.value ? `确定要删除"${deletingItem.value.name}"吗？此操作不可恢复。` : ''
})

function handleDeleteItem(type: 'env', id: string, name: string) {
  deletingItem.value = { type, id, name }
  showDeleteConfirm.value = true
}

async function confirmDeleteItem() {
  if (!deletingItem.value) return

  const { type, id } = deletingItem.value

  try {
    const dataService = new DataService()
    await dataService.deleteItem(type, id)
    await appStore.refreshData()
    showToast('已删除')
    emit('saved')
  } catch (err: any) {
    showToast(err.message || '删除失败', true)
  } finally {
    showDeleteConfirm.value = false
    deletingItem.value = null
  }
}
</script>

<template>
  <Layout>
    <draggable
      v-model="localEnvironments"
      item-key="id"
      class="manage-list"
      @end="onEnvDragEnd"
      :animation="200"
      handle=".draggable"
    >
      <template #item="{ element: env }">
        <div class="manage-item draggable">
          <template v-if="editingId === env.id">
            <div style="display: flex; gap: 8px; align-items: center; flex: 1; min-height: 32px;">
              <ColorPicker
                v-model="editingColor"
                :color-options="colorOptions"
                style="--color-picker-size: 30px"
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
              <button class="action-btn" @click="saveRename(env.id)" title="保存"><Icon icon="mdi:check" :width="16" :height="16" /></button>
              <button class="action-btn" @click="cancelRename" title="取消"><Icon icon="mdi:close" :width="16" :height="16" /></button>
            </div>
          </template>
          <template v-else>
            <div class="item-name">
              <span :style="{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: env.color, marginRight: '8px' }"></span>
              {{ env.name }}
            </div>
            <div class="item-actions">
              <button class="action-btn" @click="startRename(env.id, env.name, env.color)" title="重命名"><Icon icon="mdi:pencil" :width="16" :height="16" /></button>
              <button class="action-btn del" @click="handleDeleteItem('env', env.id, env.name)" title="删除"><Icon icon="mdi:close" :width="16" :height="16" /></button>
            </div>
          </template>
        </div>
      </template>
    </draggable>

    <template #footer>
      <!-- 添加新环境 -->
      <div class="add-item-section">
        <div class="section-header">
          <Icon icon="mdi:plus-circle-outline" :width="18" :height="18" />
          <span>添加新环境</span>
        </div>
        <div class="add-item-form">
          <ColorPicker
            v-model="newItemColor"
            :color-options="colorOptions"
          />
          <input
            v-model="newItemName"
            type="text"
            placeholder="输入环境名称"
            @keyup.enter="handleAddItem"
            class="item-input-field"
          >
          <button class="btn btn-primary add-btn" @click="handleAddItem">
            <Icon icon="mdi:plus" :width="18" :height="18" />
            <span>添加</span>
          </button>
        </div>
        <div class="form-hint">
          <Icon icon="mdi:lightbulb-outline" :width="14" :height="14" />
          <span>提示：拖动项目可以调整顺序</span>
        </div>
      </div>
    </template>

    <!-- 删除确认对话框 -->
    <ConfirmDialog
      v-model="showDeleteConfirm"
      title="删除确认"
      :message="deleteConfirmMessage"
      type="danger"
      confirm-text="删除"
      @confirm="confirmDeleteItem"
    />
  </Layout>
</template>

<style scoped lang="scss">
.manage-list {
  min-height: 50px;
  --color-picker-size: 30px;
  flex: 1 1 auto;
  overflow: auto;
}

.manage-item {
  transition: all 0.2s;
  min-height: 50px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: grab;
  border-bottom: 1px solid var(--border);

  &:hover {
    border-color: var(--primary);
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.1);
  }

  .item-name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
  }

  .item-input {
    flex: 1;
    padding: 6px 10px;
    font-size: 0.95rem;
    border: 1px solid var(--primary);
    border-radius: 6px;
    background: var(--bg-card);
    color: var(--text);
    min-height: 32px;
    box-sizing: border-box;
  }

  .item-actions {
    display: flex;
    gap: 6px;
    transition: 0.2s;
    flex-shrink: 0;
    min-width: 72px;
    justify-content: flex-end;
  }

  .action-btn {
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    border: none;
    cursor: pointer;
    background: transparent;
    color: var(--text-light);
    transition: all 0.2s;
    flex-shrink: 0;

    &:hover {
      background: var(--hover-bg);
      color: var(--text);
    }

    &.del:hover {
      background: rgba(239, 68, 68, 0.1);
      color: var(--danger);
    }
  }
}

/* 添加项目区域 */
.add-item-section {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 2px solid var(--border);
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.add-item-form {
  display: flex;
  gap: 8px;
  align-items: center;
}

.item-input-field {
  flex: 1;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-input);
  color: var(--text);
  font-size: 14px;
  transition: all 0.2s;

  &:focus {
    outline: none;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
  }
}

.add-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
}

.form-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  font-size: 13px;
  color: var(--text-light);
}

@media (max-width: 768px) {
  .add-item-form {
    flex-wrap: wrap;
  }

  .item-input-field {
    min-width: 100%;
    order: 3;
  }
}
</style>

<script setup lang="ts">
import type { Category } from '~/types/database'
import { DataService } from '~/services/dataService'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'
import draggable from 'vuedraggable'
import Layout from './ManageContentLayout.vue'

const props = defineProps<{
  categories: Category[]
}>()

const emit = defineEmits<{
  saved: []
}>()

const appStore = useAppStore()
const { showToast } = useToast()
const { t } = useI18n()
const {
  readCategoryTitleVisible,
  writeCategoryTitleVisible,
  readCategoryViewMode,
  writeCategoryViewMode
} = useCategorySettingsBase()

// 切换分类标题栏可见性
function toggleCategoryTitle(categoryId: string) {
  const newVal = !readCategoryTitleVisible(categoryId)
  writeCategoryTitleVisible(categoryId, newVal)
  showToast(newVal ? t('manageCategories.titleShown') : t('manageCategories.titleHidden'))
}

// 切换单个分类的视图模式
function toggleCategoryView(categoryId: string) {
  const newMode = readCategoryViewMode(categoryId) === 'normal' ? 'compact' : 'normal'
  writeCategoryViewMode(categoryId, newMode)
  showToast(newMode === 'compact' ? t('manageCategories.switchedCompact') : t('manageCategories.switchedNormal'))
}

// 使用本地响应式数据
const localCategories = ref<Category[]>([])

// 监听 props 变化，同步到本地数据
watch(() => props.categories, (newVal) => {
  localCategories.value = [...newVal]
}, { immediate: true, deep: true })

// vuedraggable 拖拽结束处理
async function onCategoryDragEnd() {
  try {
    const dataService = new DataService()
    await dataService.batchUpdateSortOrder('categories', localCategories.value)
    await appStore.refreshData()
    showToast(t('manageCategories.sortUpdated'))
  } catch (err: any) {
    showToast(err.message || t('manageCategories.sortFailed'), true)
  }
}

// 编辑状态
const editingId = ref<string | null>(null)
const editingName = ref('')

// 开始重命名
function startRename(id: string, currentName: string) {
  editingId.value = id
  editingName.value = currentName
}

// 保存重命名
async function saveRename(id: string) {
  if (!editingName.value.trim()) {
    showToast(t('manageCategories.nameRequired'), true)
    return
  }

  try {
    const dataService = new DataService()
    await dataService.renameItem('category', id, editingName.value)
    await appStore.refreshData()
    showToast(t('manageCategories.updated'))
    editingId.value = null
    editingName.value = ''
  } catch (err: any) {
    showToast(err.message || t('manageCategories.updateFailed'), true)
  }
}

// 取消重命名
function cancelRename() {
  editingId.value = null
  editingName.value = ''
}

// 新项目名称
const newItemName = ref('')

// 添加新项目
async function handleAddItem() {
  if (!newItemName.value.trim()) {
    showToast(t('manageCategories.enterName'), true)
    return
  }

  try {
    const dataService = new DataService()
    const list = props.categories
    const maxSortOrder = list.length > 0
      ? Math.max(...list.map(item => item.sort_order))
      : 0
    const sortOrder = maxSortOrder + 100

    await dataService.createItem('category', newItemName.value, sortOrder)
    await appStore.refreshData()

    showToast(t('manageCategories.added'))
    newItemName.value = ''
    emit('saved')
  } catch (err: any) {
    showToast(err.message || t('manageCategories.addFailed'), true)
  }
}

// 删除项目
const deletingItem = ref<{ type: 'category'; id: string; name: string } | null>(null)
const showDeleteConfirm = ref(false)

const deleteConfirmMessage = computed(() => {
  return deletingItem.value ? t('manageCategories.deleteConfirm', { name: deletingItem.value.name }) : ''
})

function handleDeleteItem(type: 'category', id: string, name: string) {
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
    showToast(t('manageCategories.deleted'))
    emit('saved')
  } catch (err: any) {
    showToast(err.message || t('manageCategories.deleteFailed'), true)
  } finally {
    showDeleteConfirm.value = false
    deletingItem.value = null
  }
}
</script>

<template>
  <Layout>
    <draggable
      v-model="localCategories"
      item-key="id"
      class="manage-list"
      @end="onCategoryDragEnd"
      :animation="200"
      handle=".draggable"
    >
      <template #item="{ element: cat }">
        <div class="manage-item draggable">
          <template v-if="editingId === cat.id">
            <div style="display: flex; gap: 8px; align-items: center; flex: 1;">
              <input
                v-model="editingName"
                class="item-input"
                type="text"
                @keyup.enter="saveRename(cat.id)"
                @keyup.escape="cancelRename"
                autofocus
              >
            </div>
            <div class="item-actions" style="opacity: 1;">
              <button class="action-btn" @click="saveRename(cat.id)" :title="t('common.save')"><Icon icon="mdi:check" :width="16" :height="16" /></button>
              <button class="action-btn" @click="cancelRename" :title="t('common.cancel')"><Icon icon="mdi:close" :width="16" :height="16" /></button>
            </div>
          </template>
          <template v-else>
            <div class="item-name">
              <span>{{ cat.name }}</span>
            </div>
            <div class="item-actions">
              <button
                class="action-btn"
                @click="toggleCategoryTitle(cat.id)"
                :title="readCategoryTitleVisible(cat.id) ? t('manageCategories.clickHideTitle') : t('manageCategories.clickShowTitle')"
                :class="{ 'title-visible-active': readCategoryTitleVisible(cat.id) }"
              >
                <Icon :icon="readCategoryTitleVisible(cat.id) ? 'mdi:eye' : 'mdi:eye-off'" :width="16" :height="16" />
              </button>
              <button
                class="action-btn"
                @click="toggleCategoryView(cat.id)"
                :title="readCategoryViewMode(cat.id) === 'normal' ? t('manageCategories.switchCompact') : t('manageCategories.switchNormal')"
              >
                <Icon :icon="readCategoryViewMode(cat.id) === 'normal' ? 'mdi:view-grid' : 'mdi:view-list'" :width="16" :height="16" />
              </button>
              <button class="action-btn" @click="startRename(cat.id, cat.name)" :title="t('manageCategories.rename')"><Icon icon="mdi:pencil" :width="16" :height="16" /></button>
              <button class="action-btn del" @click="handleDeleteItem('category', cat.id, cat.name)" :title="t('manageCategories.delete')"><Icon icon="mdi:close" :width="16" :height="16" /></button>
            </div>
          </template>
        </div>
      </template>
    </draggable>

    <template #footer>

      <!-- 添加新分类 -->
      <div class="add-item-section">
        <div class="section-header">
          <Icon icon="mdi:plus-circle-outline" :width="18" :height="18" />
          <span>{{ t('manageCategories.addTitle') }}</span>
        </div>
        <div class="add-item-form">
          <input
            v-model="newItemName"
            type="text"
            :placeholder="t('manageCategories.namePlaceholder')"
            @keyup.enter="handleAddItem"
            class="item-input-field"
          >
          <button class="btn btn-primary add-btn" @click="handleAddItem">
            <Icon icon="mdi:plus" :width="18" :height="18" />
            <span>{{ t('common.add') }}</span>
          </button>
        </div>
        <div class="form-hint">
          <Icon icon="mdi:lightbulb-outline" :width="14" :height="14" />
          <span>{{ t('manageCategories.dragHint') }}</span>
        </div>
      </div>
    </template>

    <!-- 删除确认对话框 -->
    <ConfirmDialog
      v-model="showDeleteConfirm"
      :title="t('manageCategories.deleteTitle')"
      :message="deleteConfirmMessage"
      type="danger"
      :confirm-text="t('common.delete')"
      @confirm="confirmDeleteItem"
    />
  </Layout>
</template>

<style scoped lang="scss">
.manage-list {
  min-height: 100%;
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
    min-width: 130px;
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

    &.title-visible-active {
      color: var(--primary);
    }

    &.title-visible-active:hover {
      background: rgba(59, 130, 246, 0.1);
      color: var(--primary);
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

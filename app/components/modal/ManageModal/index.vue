<script setup lang="ts">
import type { Category, Environment } from '~/types/database'
import Dialog from '~/components/common/Dialog.vue'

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
// 真实登录且未浏览他人公开空间时，才可修改自己空间的配置
const { isAuthenticated } = useAuth()
const { t } = useI18n()

// 活动标签页
const activeTab = ref<'taxonomy' | 'settings' | 'backup' | 'users'>('taxonomy')
// 分类与环境内部的二级标签
const activeTaxonomyTab = ref<'categories' | 'environments'>('categories')

// 分类批量操作：各分类设置一致时返回该值，否则为 null
const { showToast } = useToast()
const {
  readCategoryTitleVisible,
  writeCategoryTitleVisible,
  readCategoryViewMode,
  writeCategoryViewMode
} = useCategorySettingsBase()

const allTitleVisible = computed<boolean | null>(() => {
  if (props.categories.length === 0) return null
  const first = readCategoryTitleVisible(props.categories[0]!.id)
  return props.categories.every(cat => readCategoryTitleVisible(cat.id) === first) ? first : null
})

const allViewMode = computed<'normal' | 'compact' | null>(() => {
  if (props.categories.length === 0) return null
  const first = readCategoryViewMode(props.categories[0]!.id)
  return props.categories.every(cat => readCategoryViewMode(cat.id) === first) ? first : null
})

function toggleAllTitles() {
  const visible = allTitleVisible.value !== true
  props.categories.forEach(cat => writeCategoryTitleVisible(cat.id, visible))
  showToast(visible ? t('manage.allTitlesShown') : t('manage.allTitlesHidden'))
}

function toggleAllViewModes() {
  const mode: 'normal' | 'compact' = allViewMode.value === 'compact' ? 'normal' : 'compact'
  props.categories.forEach(cat => writeCategoryViewMode(cat.id, mode))
  showToast(mode === 'compact' ? t('manage.allCompact') : t('manage.allNormal'))
}

// 关闭模态框
function handleClose() {
  emit('update:modelValue', false)
}


</script>

<template>
  <Dialog 
    :model-value="modelValue" 
    @update:model-value="emit('update:modelValue', $event)"
    :title="t('manage.title')"
    :max-width="'600px'"
    height="95vh"
    :scrollable="true"
    :overlay="false"
    class="manage-modal"
  >
    <!-- 标签页导航 -->
    <div class="tabs-nav">
      <button
        class="tab-btn"
        :class="{ active: activeTab === 'taxonomy' }"
        @click="activeTab = 'taxonomy'"
      >
        <Icon icon="mdi:folder-multiple-outline" :width="18" :height="18" />
        <span>{{ t('manage.tabTaxonomy') }}</span>
      </button>
      <button
        v-if="isAuthenticated"
        class="tab-btn"
        :class="{ active: activeTab === 'settings' }"
        @click="activeTab = 'settings'"
      >
        <Icon icon="mdi:cog-outline" :width="18" :height="18" />
        <span>{{ t('manage.tabSettings') }}</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'users' }"
        @click="activeTab = 'users'"
      >
        <Icon icon="mdi:account-group-outline" :width="18" :height="18" />
        <span>{{ t('manage.tabUsers') }}</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'backup' }"
        @click="activeTab = 'backup'"
      >
        <Icon icon="mdi:database-outline" :width="18" :height="18" />
        <span>{{ t('manage.tabBackup') }}</span>
      </button>
    </div>

    <!-- 标签内容区域 -->
    <div class="tab-content">
      <div v-if="activeTab === 'taxonomy'" class="taxonomy-panel">
        <div class="subtabs-nav">
          <button
            class="subtab-btn"
            :class="{ active: activeTaxonomyTab === 'categories' }"
            @click="activeTaxonomyTab = 'categories'"
          >
            <Icon icon="mdi:folder-outline" :width="16" :height="16" />
            <span>{{ t('manage.categories') }}</span>
            <span class="subtab-badge">{{ categories.length }}</span>
          </button>
          <button
            class="subtab-btn"
            :class="{ active: activeTaxonomyTab === 'environments' }"
            @click="activeTaxonomyTab = 'environments'"
          >
            <Icon icon="mdi:server-outline" :width="16" :height="16" />
            <span>{{ t('manage.environments') }}</span>
            <span class="subtab-badge">{{ environments.length }}</span>
          </button>

          <!-- 分类批量操作 -->
          <div
            v-if="activeTaxonomyTab === 'categories' && categories.length > 0"
            class="batch-actions"
          >
            <button
              type="button"
              class="batch-icon-btn"
              :title="allTitleVisible === true ? t('manage.allHideTitles') : t('manage.allShowTitles')"
              @click="toggleAllTitles"
            >
              <Icon :icon="allTitleVisible === false ? 'mdi:eye-off' : 'mdi:eye'" :width="15" :height="15" />
            </button>
            <button
              type="button"
              class="batch-icon-btn"
              :title="allViewMode === 'compact' ? t('manage.allToNormal') : t('manage.allToCompact')"
              @click="toggleAllViewModes"
            >
              <Icon :icon="allViewMode === 'compact' ? 'mdi:view-list' : 'mdi:view-grid'" :width="15" :height="15" />
            </button>
          </div>
        </div>
        <div class="taxonomy-body">
          <ModalManageModalManageCategories
            v-if="activeTaxonomyTab === 'categories'"
            :categories="categories"
            @saved="emit('saved')"
          />
          <ModalManageModalManageEnvironments
            v-else
            :environments="environments"
            @saved="emit('saved')"
          />
        </div>
      </div>
      <ModalManageModalManageSettings v-else-if="activeTab === 'settings'" @close="handleClose" />
      <ModalManageModalManageBackup v-else-if="activeTab === 'backup'" />
      <ModalManageModalManageUsers v-else-if="activeTab === 'users'" />
    </div>
  </Dialog>
</template>

<style lang="scss">
    .dialog-content.manage-modal {
      max-height: 95vh;
      .dialog-body {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        
        .tabs-nav {
          flex-shrink: 0;
        }
        
        .tab-content {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;
        }
      }
    }
</style>
<style scoped lang="scss">
/* 标签页导航 */
.tabs-nav {
  display: flex;
  gap: 8px;
  padding-bottom: 16px;
  border-bottom: 2px solid var(--border);
  overflow-x: auto;
  flex-shrink: 0;
  
  &::-webkit-scrollbar {
    height: 0;
  }
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border: none;
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  flex-shrink: 0;
  
  &:hover {
    background: var(--hover-bg);
    color: var(--text);
  }
  
  &.active {
    background: var(--primary);
    color: #fff;
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  }
  
  span {
    line-height: 1;
  }
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 12px;
  font-weight: 600;
  
  .tab-btn:not(.active) & {
    background: var(--bg-card);
    color: var(--text-secondary);
  }
}

/* 分类 / 环境合并面板 */
.taxonomy-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;

  .taxonomy-body {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;

    :deep(.manage-content-layout) {
      flex: 1;
      min-height: 0;
      height: auto;
    }
  }
}

/* 分类 / 环境二级标签 */
.subtabs-nav {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;

  .batch-actions {
    display: flex;
    gap: 4px;
    margin-left: auto;
    flex-shrink: 0;
  }

  .batch-icon-btn {
    width: 30px;
    height: 30px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      border-color: var(--primary);
      background: var(--hover-bg);
      color: var(--text);
    }
  }

  .subtab-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      background: var(--hover-bg);
      color: var(--text);
    }

    &.active {
      border-color: var(--primary);
      background: rgba(59, 130, 246, 0.12);
      color: var(--primary);

      .subtab-badge {
        background: rgba(59, 130, 246, 0.18);
      }
    }

    span {
      line-height: 1;
    }
  }

  .subtab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--bg-card);
    font-size: 11px;
    font-weight: 600;
  }
}

/* 标签内容区域 */
.tab-content {
  padding: 15px 0 0;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

/* 移动端优化 */
@media (max-width: 768px) {
  .tabs-nav {
    gap: 6px;
    padding-bottom: 12px;
  }
  
  .tab-btn {
    padding: 8px 12px;
    font-size: 13px;
    
    svg {
      width: 16px;
      height: 16px;
    }
  }
  
  .tab-badge {
    min-width: 18px;
    height: 18px;
    font-size: 11px;
  }
}

@media (max-width: 480px) {
  .tab-btn span:not(.tab-badge) {
    display: none;
  }
  
  .tab-btn {
    padding: 8px 10px;
  }
}
</style>

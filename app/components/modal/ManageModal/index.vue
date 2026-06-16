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

// 活动标签页
const activeTab = ref<'categories' | 'environments' | 'settings' | 'backup' | 'users'>('categories')

// 关闭模态框
function handleClose() {
  emit('update:modelValue', false)
}


</script>

<template>
  <Dialog 
    :model-value="modelValue" 
    @update:model-value="emit('update:modelValue', $event)"
    title="设置"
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
        :class="{ active: activeTab === 'categories' }"
        @click="activeTab = 'categories'"
      >
        <Icon icon="mdi:folder-outline" :width="18" :height="18" />
        <span>分类</span>
        <span class="tab-badge">{{ categories.length }}</span>
      </button>
      <button
        class="tab-btn"
        :class="{ active: activeTab === 'environments' }"
        @click="activeTab = 'environments'"
      >
        <Icon icon="mdi:server-outline" :width="18" :height="18" />
        <span>环境</span>
        <span class="tab-badge">{{ environments.length }}</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'settings' }"
        @click="activeTab = 'settings'"
      >
        <Icon icon="mdi:cog-outline" :width="18" :height="18" />
        <span>系统设置</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'users' }"
        @click="activeTab = 'users'"
      >
        <Icon icon="mdi:account-group-outline" :width="18" :height="18" />
        <span>用户管理</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'backup' }"
        @click="activeTab = 'backup'"
      >
        <Icon icon="mdi:database-outline" :width="18" :height="18" />
        <span>备份恢复</span>
      </button>
    </div>

    <!-- 标签内容区域 -->
    <div class="tab-content">
      <ModalManageModalManageCategories
        v-if="activeTab === 'categories'"
        :categories="categories"
        @saved="emit('saved')"
      />
      <ModalManageModalManageEnvironments
        v-else-if="activeTab === 'environments'"
        :environments="environments"
        @saved="emit('saved')"
      />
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

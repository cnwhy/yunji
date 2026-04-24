<script setup lang="ts">
import { Icon } from '@iconify/vue'

const props = defineProps<{
  categoryName: string
  viewMode?: 'normal' | 'compact'
}>()

const emit = defineEmits<{
  click: []
}>()
</script>

<template>
  <div 
    class="site-card add-site-card"
    :class="{ 'compact': viewMode === 'compact' }"
    @click="emit('click')"
  >
    <div class="site-icon add-icon">
      <Icon icon="mdi:plus" :width="24" :height="24" />
    </div>
    <div v-if="viewMode !== 'compact'" class="site-info">
      <div class="site-name">添加站点</div>
      <div class="site-url">点击添加到 {{ categoryName }}</div>
    </div>
    <div v-else class="site-name-compact">添加</div>
  </div>
</template>

<style scoped>
.add-site-card {
  cursor: pointer;
  border: 2px dashed var(--border);
}

.add-site-card.compact {
  padding: 6px;
  flex-direction: column;
  text-align: center;
  gap: 4px;
  background: transparent;
  border: none;
  box-shadow: none;
  min-width: 90px;
  flex: 0 0 auto;
}

.add-site-card.compact:hover {
  background: var(--hover-bg);
  border-radius: 8px;
}

.add-site-card:not(.compact):hover {
  border-color: var(--primary);
  background: rgba(59, 130, 246, 0.05);
}

.add-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.add-site-card.compact .add-icon {
  width: 64px;
  height: 64px;
}

.add-site-card:hover .add-icon {
  color: var(--primary);
  transform: scale(1.1);
}

.add-site-card .site-name {
  color: var(--text-secondary);
}

.add-site-card:hover .site-name {
  color: var(--primary);
}

.add-site-card .site-url {
  font-size: 12px;
}

.site-name-compact {
  color: var(--text-secondary);
  font-size: 12px;
}

.add-site-card.compact:hover .site-name-compact {
  color: var(--primary);
}
</style>

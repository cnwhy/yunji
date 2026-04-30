<script setup lang="ts">
import { PopoverRoot, PopoverTrigger, PopoverContent, PopoverPortal } from 'reka-ui'
import { ref } from 'vue'

const props = defineProps<{
  modelValue: string
  colorOptions: Array<{ value: string; name: string }>
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

// 控制 Popover 的打开/关闭状态
const isOpen = ref(false)

// 选择颜色
const selectColor = (color: string) => {
  emit('update:modelValue', color)
  // 选择后关闭浮层
  isOpen.value = false
}
</script>

<template>
  <PopoverRoot :open="isOpen" @update:open="isOpen = $event">
    <!-- 触发按钮 -->
    <PopoverTrigger as-child>
      <button 
        class="color-picker-trigger"
        :style="{ backgroundColor: modelValue }"
        title="点击选择颜色"
      >
      </button>
    </PopoverTrigger>

    <!-- 颜色选择浮层 -->
    <PopoverPortal>
      <PopoverContent 
        class="color-picker-popup reka-popover-content" 
        :side-offset="8"
        align="start"
        :collision-padding="8"
        avoid-collisions
      >
        <div class="color-picker-grid">
          <button
            v-for="color in colorOptions"
            :key="color.value"
            @click="selectColor(color.value)"
            class="color-option-btn"
            :class="{ selected: modelValue === color.value }"
            :style="{ backgroundColor: color.value }"
            :title="color.name"
          >
            <span v-if="modelValue === color.value" class="color-check">✓</span>
          </button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style>
/* Reka UI Popover 需要全局样式，因为使用 Portal 渲染到 body */
.color-picker-popup.reka-popover-content {
  background: var(--bg-card) !important;
  border: 1px solid var(--border) !important;
  border-radius: 12px !important;
  padding: 16px !important;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3) !important;
  z-index: 9999 !important;
  animation: popoverShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: var(--reka-popover-content-transform-origin, center);
}

.color-picker-popup.reka-popover-content:focus {
  outline: none;
}

.color-picker-popup.reka-popover-content[data-side="top"] {
  animation: popoverShowFromBottom 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.color-picker-popup.reka-popover-content[data-side="bottom"] {
  animation: popoverShowFromTop 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes popoverShow {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes popoverShowFromTop {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes popoverShowFromBottom {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.color-picker-popup .color-picker-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

/* 颜色选项按钮 */
.color-picker-popup .color-option-btn {
  position: relative;
  width: 48px;
  height: 48px;
  border: 3px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.color-picker-popup .color-option-btn:hover {
  transform: scale(1.1);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.color-picker-popup .color-option-btn.selected {
  border-color: white;
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}

.color-picker-popup .color-check {
  color: white;
  font-size: 1.2rem;
  font-weight: bold;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

@media (max-width: 768px) {
  .color-picker-popup .color-picker-grid {
    grid-template-columns: repeat(4, 1fr);
  }
  
  .color-picker-popup .color-option-btn {
    width: 44px;
    height: 44px;
  }
}
</style>

<style scoped>
.color-picker-trigger {
  width: var(--color-picker-size, 40px);
  height: var(--color-picker-size, 40px);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  /* 保持稳定的布局，避免 hover 状态变化导致尺寸改变 */
  box-sizing: border-box;
}

.color-picker-trigger:hover {
  border-color: var(--primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  /* 移除 transform，避免影响 Popover 定位 */
}

/* 当 Popover 打开时，保持触发按钮的激活状态样式 */
.color-picker-trigger:active,
.color-picker-trigger:focus {
  border-color: var(--primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  outline: none;
}
</style>

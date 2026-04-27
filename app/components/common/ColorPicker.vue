<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const props = defineProps<{
  modelValue: string
  colorOptions: Array<{ value: string; name: string }>
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const showPicker = ref(false)
const pickerRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLElement | null>(null)
const popupPosition = ref({ top: 0, left: 0 })

// 打开颜色选择器
const open = () => {
  // 计算弹层位置
  if (triggerRef.value) {
    const rect = triggerRef.value.getBoundingClientRect()
    const popupWidth = 240 // 估算的弹层宽度（4个按钮 * 48px + 间距）
    const popupHeight = 140 // 估算的弹层高度（2行 * 48px + 间距 + padding）
    
    // 默认显示在按钮下方
    let top = rect.bottom + 8
    let left = rect.left
    
    // 如果底部空间不够，显示在按钮上方
    if (top + popupHeight > window.innerHeight) {
      top = rect.top - popupHeight - 8
    }
    
    // 如果右侧空间不够，向左对齐
    if (left + popupWidth > window.innerWidth) {
      left = window.innerWidth - popupWidth - 16
    }
    
    // 确保不超出左边界
    if (left < 16) {
      left = 16
    }
    
    popupPosition.value = { top, left }
  }
  
  showPicker.value = true
}

// 关闭颜色选择器
const close = () => {
  showPicker.value = false
}

// 选择颜色
const selectColor = (color: string) => {
  emit('update:modelValue', color)
  showPicker.value = false
}

// 点击外部关闭
const handleClickOutside = (e: MouseEvent) => {
  if (showPicker.value && pickerRef.value && !pickerRef.value.contains(e.target as Node)) {
    showPicker.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})

// ESC 键关闭
const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && showPicker.value) {
    showPicker.value = false
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="color-picker-wrapper">
    <!-- 触发按钮 -->
    <button 
      ref="triggerRef"
      @click.stop="open"
      class="color-picker-trigger"
      :style="{ backgroundColor: modelValue }"
      title="点击选择颜色"
    >
    </button>

    <!-- 颜色选择浮层 -->
    <Teleport to="body">
      <div 
        v-show="showPicker" 
        ref="pickerRef"
        class="color-picker-popup"
        :style="{
          top: `${popupPosition.top}px`,
          left: `${popupPosition.left}px`
        }"
      >
        <div class="color-picker-grid">
          <button
            v-for="color in colorOptions"
            :key="color.value"
            @click.stop="selectColor(color.value)"
            class="color-option-btn"
            :class="{ selected: modelValue === color.value }"
            :style="{ backgroundColor: color.value }"
            :title="color.name"
          >
            <span v-if="modelValue === color.value" class="color-check">✓</span>
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.color-picker-wrapper {
  position: relative;
  display: inline-block;
  --color-picker-size: 40px;
}

.color-picker-trigger {
  width: var(--color-picker-size);
  height: var(--color-picker-size);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.color-picker-trigger:hover {
  transform: scale(1.05);
  border-color: var(--primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* 颜色选择浮层 */
.color-picker-popup {
  position: fixed;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  z-index: 9999 !important;
  animation: popupFadeIn 0.2s ease;
}

@keyframes popupFadeIn {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.color-picker-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

/* 颜色选项按钮 */
.color-option-btn {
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

.color-option-btn:hover {
  transform: scale(1.1);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.color-option-btn.selected {
  border-color: white;
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}

.color-check {
  color: white;
  font-size: 1.2rem;
  font-weight: bold;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

@media (max-width: 768px) {
  .color-picker-grid {
    grid-template-columns: repeat(4, 1fr);
  }
  
  .color-option-btn {
    width: 44px;
    height: 44px;
  }
}
</style>

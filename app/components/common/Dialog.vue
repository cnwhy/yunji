<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogClose, DialogTitle } from 'reka-ui'
import { Icon } from '@iconify/vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  description?: string
  maxWidth?: string
  closeOnOverlayClick?: boolean
}>(), {
  modelValue: false,
  title: '',
  description: '',
  maxWidth: '480px',
  closeOnOverlayClick: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'open': []
  'close': []
}>()

const open = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

function handleOpenChange(value: boolean) {
  open.value = value
  if (value) {
    emit('open')
  } else {
    emit('close')
  }
}
</script>

<template>
  <DialogRoot :open="open" @update:open="handleOpenChange">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent 
        class="dialog-content" 
        :style="{ maxWidth }"
        @pointer-down-outside="(event) => {
          if (!closeOnOverlayClick) {
            event.preventDefault()
          }
        }"
      >
        <DialogTitle v-if="title" class="dialog-title">
          {{ title }}
        </DialogTitle>
        
        <div class="dialog-body">
          <slot />
        </div>
        
        <div v-if="$slots.footer" class="dialog-footer">
          <slot name="footer" />
        </div>
        
        <DialogClose class="dialog-close-btn" aria-label="关闭">
          <Icon icon="mdi:close" :width="20" :height="20" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.dialog-overlay {
  position: fixed;
  inset: 0;
  background: var(--overlay-bg);
  backdrop-filter: blur(4px);
  animation: overlayShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 100;
}

.dialog-content {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 92%;
  max-width: 480px;
  background: var(--modal-bg);
  border-radius: 16px;
  padding: 24px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.2);
  border: 1px solid var(--border);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  animation: contentShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 101;
}

.dialog-content:focus {
  outline: none;
}

.dialog-title {
  margin: 0 0 20px 0;
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--text);
  padding-right: 32px;
  flex-shrink: 0;
}

.dialog-body {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.dialog-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

.dialog-close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--text-light);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.dialog-close-btn:hover {
  background: var(--hover-bg);
  color: var(--text);
}

@keyframes overlayShow {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes contentShow {
  from {
    opacity: 0;
    transform: translate(-50%, -48%) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .dialog-content {
    width: 95%;
    padding: 20px;
    max-height: 85vh;
  }
  
  .dialog-title {
    font-size: 1.1rem;
    margin-bottom: 16px;
  }
}
</style>

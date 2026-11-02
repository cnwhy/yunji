<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogClose, DialogTitle } from 'reka-ui'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  description?: string
  maxWidth?: string
  height?: string
  scrollable?: boolean
  overlay?: boolean
  closeOnOverlayClick?: boolean
  class?: string
}>(), {
  modelValue: false,
  title: '',
  description: '',
  maxWidth: '480px',
  height: 'auto',
  scrollable: true,
  overlay: true,
  closeOnOverlayClick: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'open': []
  'close': []
}>()

const { t } = useI18n()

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
      <DialogOverlay :class="['dialog-overlay', { 'dialog-overlay-hidden': !overlay }]" />
      <DialogContent 
        class="dialog-content" 
        :class="props.class"
        :style="{ maxWidth, height: height !== 'auto' ? height : undefined }"
        @pointer-down-outside="(event) => {
          if (!closeOnOverlayClick) {
            event.preventDefault()
          }
        }"
      >
        <DialogTitle v-if="title" class="dialog-title">
          {{ title }}
        </DialogTitle>
        
        <div class="dialog-body" :class="{ 'dialog-body-scrollable': scrollable }">
          <slot />
        </div>
        
        <div v-if="$slots.footer" class="dialog-footer">
          <slot name="footer" />
        </div>
        
        <DialogClose class="dialog-close-btn" :aria-label="t('dialog.closeLabel')">
          <Icon icon="mdi:close" :width="20" :height="20" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped lang="scss">
.dialog-overlay {
  position: fixed;
  inset: 0;
  background: var(--overlay-bg);
  backdrop-filter: blur(3px);
  animation: overlayShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 100;
  &-hidden {
    backdrop-filter: blur(0px);
    background-color: color-mix(in srgb, var(--overlay-bg) 50%, transparent);
  }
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
  backdrop-filter: blur(3px);
  padding: 24px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.2);
  border: 1px solid var(--border);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  animation: contentShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 101;

  /* 当设置了固定高度时，覆盖 max-height */
  &[style*="height"] {
    max-height: none;
  }

  &:focus {
    outline: none;
  }
  
  &:active {
    outline: none;
  }
  &[aria-hidden="true"] {
    opacity: 0.6;
  }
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
  min-height: 0;

  /* 只有当 scrollable 为 true 时才允许滚动 */
  &.dialog-body-scrollable {
    overflow-y: auto;
  }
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

  &:hover {
    background: var(--hover-bg);
    color: var(--text);
  }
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

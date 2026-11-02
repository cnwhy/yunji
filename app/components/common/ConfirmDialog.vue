<script setup lang="ts">
import Dialog from './Dialog.vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  message?: string
  confirmText?: string
  cancelText?: string
  type?: 'default' | 'danger' | 'warning' | 'info'
  loading?: boolean
}>(), {
  modelValue: false,
  title: '',
  message: '',
  confirmText: '',
  cancelText: '',
  type: 'default',
  loading: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'confirm': []
  'cancel': []
}>()

const { t } = useI18n()

// 未传入时使用本地化默认文案
const titleText = computed(() => props.title || t('confirmDialog.defaultTitle'))
const confirmText = computed(() => props.confirmText || t('confirmDialog.confirm'))
const cancelText = computed(() => props.cancelText || t('confirmDialog.cancel'))

function handleConfirm() {
  emit('confirm')
  emit('update:modelValue', false)
}

function handleCancel() {
  emit('cancel')
  emit('update:modelValue', false)
}

function handleClose() {
  emit('update:modelValue', false)
}

// 根据类型获取图标和样式
const getTypeConfig = () => {
  const configs = {
    default: {
      icon: 'mdi:help-circle-outline',
      color: 'var(--text)'
    },
    danger: {
      icon: 'mdi:alert-circle-outline',
      color: '#ef4444'
    },
    warning: {
      icon: 'mdi:alert-outline',
      color: '#f59e0b'
    },
    info: {
      icon: 'mdi:information-outline',
      color: '#3b82f6'
    }
  }
  return configs[props.type]
}

const typeConfig = getTypeConfig()

// 确认按钮引用
const confirmButtonRef = ref<HTMLButtonElement | null>(null)

// 对话框打开时自动聚焦到确认按钮
watch(() => props.modelValue, (newValue) => {
  if (newValue) {
    // 等待 DOM 更新后聚焦
    nextTick(() => {
      confirmButtonRef.value?.focus()
    })
  }
})
</script>

<template>
  <Dialog
    :model-value="modelValue"
    :title="titleText"
    :max-width="'420px'"
    :close-on-overlay-click="!loading"
    @update:model-value="handleClose"
  >
    <div class="confirm-dialog-content">
      <div class="confirm-icon" :style="{ color: typeConfig.color }">
        <Icon :icon="typeConfig.icon" :width="48" :height="48" />
      </div>
      
      <p v-if="message" class="confirm-message">
        {{ message }}
      </p>
      
      <slot name="content" />
    </div>
    
    <template #footer>
      <div class="confirm-actions">
        <button 
          class="btn btn-cancel" 
          @click="handleCancel"
          :disabled="loading"
        >
          {{ cancelText }}
        </button>
        <button 
          ref="confirmButtonRef"
          class="btn btn-confirm" 
          :class="[`btn-${type}`]"
          @click="handleConfirm"
          :disabled="loading"
        >
          <span v-if="loading" class="loading-spinner"></span>
          <span v-else>{{ confirmText }}</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.confirm-dialog-content {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 0;
}

.confirm-icon {
  flex-shrink: 0;
  opacity: 0.9;
}

.confirm-message {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.6;
  color: var(--text-light);
  word-break: break-word;
  text-align: left;
}

.confirm-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.btn {
  padding: 8px 20px;
  border-radius: 8px;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
  min-width: 80px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.btn-cancel {
  background: var(--bg-secondary);
  color: var(--text);
  border-color: var(--border);

  &:hover:not(:disabled) {
    background: var(--hover-bg);
    border-color: var(--border-hover);
  }
}

.btn-confirm {
  background: var(--primary);
  color: white;

  &:hover:not(:disabled) {
    background: var(--primary-hover);
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }
}

.btn-danger {
  background: #ef4444;

  &:hover:not(:disabled) {
    background: #dc2626;
  }
}

.btn-warning {
  background: #f59e0b;

  &:hover:not(:disabled) {
    background: #d97706;
  }
}

.btn-info {
  background: #3b82f6;

  &:hover:not(:disabled) {
    background: #2563eb;
  }
}

.loading-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .confirm-dialog-content {
    flex-direction: column;
    text-align: center;
  }
  
  .confirm-message {
    text-align: center;
  }
  
  .confirm-actions {
    flex-direction: column-reverse;
  }
  
  .btn {
    width: 100%;
  }
}
</style>

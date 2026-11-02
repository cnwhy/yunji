<script setup lang="ts">
import { ref } from 'vue'
import Dialog from '~/components/common/Dialog.vue'
import Icon from '~/components/Icon.vue'
import { UserService } from '~/services/userService'
import { useToast } from '~/composables/useToast'

const props = defineProps<{
  modelValue: boolean
  userId?: string
  username?: string
  isAdmin?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'success'): void
  (e: 'logout'): void
}>()

const { showToast } = useToast()
const { t } = useI18n()

const form = ref({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const loading = ref(false)

// 重置表单
function resetForm() {
  form.value = {
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  }
}

// 打开对话框时重置表单
function handleOpen() {
  resetForm()
}

// 关闭对话框
function handleClose() {
  emit('update:modelValue', false)
  resetForm()
}

// 修改密码
async function handleSubmit() {
  if (!form.value.newPassword.trim()) {
    showToast(t('changePassword.newPasswordRequired'), true)
    return
  }

  if (form.value.newPassword !== form.value.confirmPassword) {
    showToast(t('changePassword.passwordsMismatch'), true)
    return
  }

  // 非管理员需要验证旧密码
  if (!props.isAdmin && !form.value.oldPassword.trim()) {
    showToast(t('changePassword.currentPasswordRequired'), true)
    return
  }

  if (!props.userId) {
    showToast(t('changePassword.idRequired'), true)
    return
  }

  loading.value = true
  try {
    const userService = new UserService()
    await userService.changePassword(props.userId, {
      oldPassword: form.value.oldPassword,
      newPassword: form.value.newPassword
    })
    showToast(t('changePassword.changedRelogin'))
    emit('success')
    // 触发登出事件，让父组件处理登出逻辑
    emit('logout')
    handleClose()
  } catch (err: any) {
    showToast(err.data?.message || t('changePassword.changeFailed'), true)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog
    :model-value="modelValue"
    @update:model-value="handleClose"
    @open="handleOpen"
    :title="t('changePassword.title')"
    :max-width="'450px'"
  >
    <div class="password-form-content">
      <!-- 用户信息显示 -->
      <div v-if="username" class="user-info-display">
        <Icon icon="mdi:account-circle" :width="20" :height="20" />
        <span>{{ username }}</span>
      </div>

      <!-- 只有非管理员才需要输入旧密码 -->
      <div 
        v-if="!isAdmin"
        class="form-row"
      >
        <label>
          <Icon icon="mdi:key-variant" :width="16" :height="16" />
          <span>{{ t('changePassword.currentPassword') }}</span>
        </label>
        <input
          v-model="form.oldPassword"
          type="password"
          :placeholder="t('changePassword.currentPasswordPlaceholder')"
          autocomplete="current-password"
        />
      </div>

      <div class="form-row">
        <label>
          <Icon icon="mdi:key-plus" :width="16" :height="16" />
          <span>{{ t('changePassword.newPassword') }}</span>
        </label>
        <input
          v-model="form.newPassword"
          type="password"
          :placeholder="t('changePassword.newPasswordPlaceholder')"
          autocomplete="new-password"
        />
      </div>

      <div class="form-row">
        <label>
          <Icon icon="mdi:shield-check" :width="16" :height="16" />
          <span>{{ t('changePassword.confirmPassword') }}</span>
        </label>
        <input
          v-model="form.confirmPassword"
          type="password"
          :placeholder="t('changePassword.confirmPasswordPlaceholder')"
          autocomplete="new-password"
        />
      </div>
    </div>

    <template #footer>
      <div class="modal-actions">
        <button class="btn" @click="handleClose">
          <Icon icon="mdi:close" :width="16" :height="16" />
          <span>{{ t('common.cancel') }}</span>
        </button>
        <button 
          class="btn btn-primary" 
          @click="handleSubmit"
          :disabled="loading"
        >
          <Icon v-if="loading" icon="mdi:loading" :width="16" :height="16" class="rotating" />
          <Icon v-else icon="mdi:check" :width="16" :height="16" />
          <span>{{ loading ? t('changePassword.updating') : t('changePassword.confirmChange') }}</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.password-form-content {
  .user-info-display {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    margin-bottom: 16px;
    border-radius: 8px;
    background: linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(139, 92, 246, 0.1) 100%);
    border: 1px solid rgba(59, 130, 246, 0.2);
    font-size: 15px;
    font-weight: 500;
    color: var(--text);
    
    svg {
      color: var(--primary);
    }
  }

  .form-row {
    margin-bottom: 16px;

    &:last-child {
      margin-bottom: 0;
    }

    label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-secondary);
      margin-bottom: 8px;
    }

    input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--bg-input);
      color: var(--text);
      font-size: 14px;
      transition: all 0.2s ease;

      &:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
      }

      &::placeholder {
        color: var(--text-muted);
      }
    }
  }
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;

  .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--text);

    &:hover:not(:disabled) {
      background: var(--bg-hover);
    }

    &.btn-primary {
      background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
      border: none;
      color: white;

      &:hover:not(:disabled) {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
      }
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }
}

.rotating {
  animation: rotate 1s linear infinite;
}

@keyframes rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>

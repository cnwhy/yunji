<template>
  <Dialog 
    :model-value="appStore.showLoginModal" 
    @update:model-value="(val) => { if (!val) appStore.closeLoginModal('cancel') }"
    :title="t('login.title')" 
    :close-on-overlay-click="false"
  >
    <form @submit.prevent="handleLogin" class="login-form">
      <div v-if="isPasswordOnly" class="public-space-auth-header">
        <div class="user-avatar-placeholder public-avatar">
          {{ username.charAt(0).toUpperCase() }}
        </div>
        <div class="auth-info">
          <div class="auth-title">{{ t('login.securityCheck') }}</div>
          <div class="auth-desc">{{ t('login.accessingSpace', { name: username }) }}</div>
        </div>
        <button type="button" class="switch-account-link" @click="handleSwitchAccount">
          {{ t('login.switchSpace') }}
        </button>
      </div>
      <div v-show="!isPasswordOnly" class="form-row">
        <label for="username">{{ t('login.spaceId') }}</label>
        <input 
          id="username"
          v-model="username" 
          type="text" 
          required
          :placeholder="t('login.spaceIdPlaceholder')"
          autocomplete="username"
        />
      </div>
      
      <div class="form-row">
        <label for="password">{{ t('login.password') }}</label>
        <input 
          id="password"
          v-model="password" 
          type="password" 
          required
          :placeholder="t('login.passwordPlaceholder')"
          autocomplete="current-password"
        />
      </div>

      <div v-if="error" class="error-message">
        <Icon icon="mdi:alert-circle" :width="16" :height="16" />
        <span>{{ error }}</span>
      </div>

      <div class="checkbox-row">
        <label class="checkbox-label">
          <input 
            type="checkbox" 
            v-model="keepLoggedIn"
            class="checkbox-input"
          />
          <span class="checkbox-text">{{ t('login.keepLoggedIn') }}</span>
        </label>
      </div>

      <div class="modal-actions">
        <button 
          type="button" 
          @click="appStore.closeLoginModal()"
          class="btn"
        >
          {{ t('common.cancel') }}
        </button>
        <button 
          type="submit"
          :disabled="isLoading"
          class="btn btn-primary"
        >
          <Icon v-if="isLoading" icon="mdi:loading" :width="18" :height="18" class="animate-spin" />
          {{ isLoading ? t('login.loggingIn') : t('header.login') }}
        </button>
      </div>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import Dialog from '~/components/common/Dialog.vue'
import { useAppStore } from '~/stores/app'

const appStore = useAppStore()
const { t } = useI18n()

const username = ref('')
const password = ref('')
const error = ref('')
const isLoading = ref(false)
const isPasswordOnly = ref(false)
const keepLoggedIn = ref(false)

// 监控登录弹框显示状态，进行状态初始化
watch(() => appStore.showLoginModal, (visible) => {
  if (visible) {
    password.value = ''
    error.value = ''
    keepLoggedIn.value = false
    if (!appStore.sessionUser && appStore.currentUser && !appStore.currentUser.isLoggedIn) {
      username.value = appStore.currentUser.username
      isPasswordOnly.value = true
    } else {
      username.value = ''
      isPasswordOnly.value = false
    }
  }
})

const handleSwitchAccount = () => {
  isPasswordOnly.value = false
  username.value = ''
}

const handleLogin = async () => {
  error.value = ''
  isLoading.value = true
  
  try {
    await appStore.login(username.value, password.value, keepLoggedIn.value)
    username.value = ''
    password.value = ''
    keepLoggedIn.value = false
    // 登录成功后自动关闭模态框
    appStore.closeLoginModal('success')
  } catch (e: any) {
    error.value = e.message || t('login.loginFailed')
  } finally {
    isLoading.value = false
  }
}
</script>

<style scoped lang="scss">
.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.public-space-auth-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: var(--hover-bg);
  border: 1px solid var(--border);
  border-radius: 10px;
  position: relative;
}

.auth-info {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;

  .auth-title {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text);
  }

  .auth-desc {
    font-size: 0.75rem;
    color: var(--text-light);
    margin-top: 2px;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    
    strong {
      color: var(--primary);
      font-weight: 600;
    }
  }
}

.switch-account-link {
  background: none;
  border: none;
  color: var(--primary);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 4px;
  transition: all 0.2s ease;
  white-space: nowrap;

  &:hover {
    background: rgba(59, 130, 246, 0.08);
    text-decoration: underline;
  }
}

.user-avatar-placeholder {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.25);
  flex-shrink: 0;

  &.public-avatar {
    background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
    box-shadow: 0 2px 4px rgba(16, 185, 129, 0.25);
  }
}

.form-row {
  margin-bottom: 0;

  label {
    display: block;
    font-size: 0.85rem;
    font-weight: 500;
    margin-bottom: 6px;
    color: var(--text-light);
  }

  input {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 0.95rem;
    background: var(--bg-input);
    color: var(--text);
    transition: 0.2s;

    &:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
    }

    &::placeholder {
      color: var(--text-light);
      opacity: 0.6;
    }
  }
}

.error-message {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  color: var(--danger);
  font-size: 0.85rem;
  animation: shake 0.3s ease-in-out;
}

.checkbox-row {
  margin-top: -8px;
  margin-bottom: 8px;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
  padding: 4px 0;
}

.checkbox-input {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--primary);
  margin: 0;
}

.checkbox-text {
  font-size: 0.85rem;
  color: var(--text-light);
  line-height: 1;
}

@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  75% { transform: translateX(5px); }
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 500;
  font-size: 0.9rem;
  transition: 0.2s;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--bg-input);
  color: var(--text);
  border: 1px solid var(--border);

  &:hover:not(:disabled) {
    background: var(--hover-bg);
    border-color: var(--primary);
    color: var(--primary);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  &.btn-primary {
    background: var(--primary);
    color: #fff;
    border: 1px solid var(--primary);

    &:hover:not(:disabled) {
      background: var(--primary-hover);
      border-color: var(--primary-hover);
      color: #fff;
    }
  }
}
</style>

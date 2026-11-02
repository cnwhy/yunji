<script setup lang="ts">
import { version as pkgVersion } from '../../package.json'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal
} from 'reka-ui'

const { showToast } = useToast()
const { t, locale, setLocale, languages, currentLanguage } = useI18n()

// 获取真实版本号
const appVersion = pkgVersion


// 步骤管理: 'checking' | 'form' | 'installing' | 'done' | 'error'
const step = ref<'checking' | 'form' | 'installing' | 'done' | 'error'>('form')
const errorMessage = ref('')
const statusMessage = ref('')

// 表单数据
const form = reactive({
  username: 'admin',
  password: '',
  confirmPassword: ''
})

const formErrors = reactive({
  username: '',
  password: '',
  confirmPassword: ''
})

const isSubmitting = ref(false)
const passwordVisible = ref(false)
const confirmPasswordVisible = ref(false)

// 初始化模式: 'create' | 'import'
const setupMode = ref<'create' | 'import'>('create')

// 导入相关
const importFile = ref<File | null>(null)
const isDragging = ref(false)
const importResult = ref<{
  username?: string
  userCount?: number
} | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

function triggerFileInput() {
  fileInputRef.value?.click()
}

// 表单验证
function validateForm(): boolean {
  let valid = true
  formErrors.username = ''
  formErrors.password = ''
  formErrors.confirmPassword = ''

  if (!form.username.trim()) {
    formErrors.username = t('setup.errUsernameRequired')
    valid = false
  } else if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(form.username.trim())) {
    formErrors.username = t('setup.errUsernameInvalid')
    valid = false
  }

  if (!form.password) {
    formErrors.password = t('setup.errPasswordRequired')
    valid = false
  } else if (form.password.length < 6) {
    formErrors.password = t('setup.errPasswordMin')
    valid = false
  }

  if (form.password !== form.confirmPassword) {
    formErrors.confirmPassword = t('setup.errPasswordsMismatch')
    valid = false
  }

  return valid
}

// 执行初始化
async function handleSubmit() {
  if (!validateForm()) return

  step.value = 'installing'
  isSubmitting.value = true
  statusMessage.value = t('setup.statusInitializing')

  try {
    const res = await $fetch<{ success: boolean; message: string; error?: string }>('/api/setup/init', {
      method: 'POST',
      body: {
        username: form.username.trim(),
        password: form.password
      }
    })

    if (res.success) {
      step.value = 'done'
      isSubmitting.value = false
      statusMessage.value = t('setup.statusInitSuccess')
      // 延迟后跳转到首页
      setTimeout(() => {
        window.location.href = '/'
      }, 1500)
    } else {
      throw new Error(res.error || t('setup.initFailed'))
    }
  } catch (err: any) {
    errorMessage.value = err.message || t('setup.initFailedRetry')
    step.value = 'error'
    isSubmitting.value = false
  }
}

// 导入备份
function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    importFile.value = file
  }
}

function handleDragOver(event: DragEvent) {
  event.preventDefault()
  isDragging.value = true
}

function handleDragLeave() {
  isDragging.value = false
}

function handleDrop(event: DragEvent) {
  event.preventDefault()
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    importFile.value = file
  }
}

function clearImportFile() {
  importFile.value = null
}

async function handleImport() {
  if (!importFile.value) return

  step.value = 'installing'
  isSubmitting.value = true
  statusMessage.value = t('setup.statusImporting')
  importResult.value = null

  try {
    // 以二进制方式上传文件
    const fileBuffer = await importFile.value.arrayBuffer()
    const res = await $fetch<{
      success: boolean
      message: string
      error?: string
      adminUser?: { id: string; username: string; role: string }
      userCount?: number
    }>('/api/setup/restore', {
      method: 'POST',
      body: fileBuffer,
      headers: {
        'Content-Type': 'application/octet-stream'
      }
    })

    if (res.success) {
      importResult.value = {
        username: res.adminUser?.username,
        userCount: res.userCount
      }
      step.value = 'done'
      isSubmitting.value = false
      statusMessage.value = res.message || t('setup.importSuccessMsg')
      
      setTimeout(() => {    
        window.location.href = '/'
      }, 1500)

    } else {
      throw new Error(res.error || t('setup.importFailed'))
    }
  } catch (err: any) {
    errorMessage.value = err.message || t('setup.importFailedCheck')
    step.value = 'error'
    isSubmitting.value = false
  }
}

function handleResetForm() {
  step.value = 'form'
  errorMessage.value = ''
}

// 页面标题
useHead({
  title: t('app.setupTitle')
})

// 密码强度指示
const passwordStrength = computed(() => {
  const pw = form.password
  if (!pw) return { level: 0, text: '', color: 'var(--border)' }
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^a-zA-Z0-9]/.test(pw)) score++

  if (score <= 1) return { level: 1, text: t('setup.strengthWeak'), color: '#ef4444' }
  if (score <= 2) return { level: 2, text: t('setup.strengthMedium'), color: '#f59e0b' }
  if (score <= 3) return { level: 3, text: t('setup.strengthStrong'), color: '#10b981' }
  return { level: 4, text: t('setup.strengthVeryStrong'), color: '#10b981' }
})
</script>

<template>
  <div class="setup-page">
    <!-- 主内容 -->
    <div class="setup-container">
      <div class="setup-card-wrap">
        <!-- 卡片右上角：语言选择 -->
        <DropdownMenuRoot>
          <DropdownMenuTrigger as-child>
            <button class="lang-trigger" :title="t('lang.switch')">
              <Icon icon="mdi:translate" :width="15" :height="15" />
              <span>{{ currentLanguage?.label }}</span>
              <Icon icon="mdi:chevron-down" :width="14" :height="14" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent class="lang-dropdown reka-dropdown-content" :side-offset="4" align="end" :collision-padding="8">
              <DropdownMenuItem
                v-for="lang in languages"
                :key="lang.lang"
                class="lang-dropdown-item"
                :class="{ active: locale === lang.lang }"
                @select="setLocale(lang.lang)"
              >
                <span>{{ lang.label }}</span>
                <Icon v-if="locale === lang.lang" icon="mdi:check" :width="14" :height="14" />
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>

      <!-- 初始化表单 -->
      <div v-if="step === 'form'" class="setup-card">
        <div class="setup-logo">
          <img src="/logo.svg" :alt="t('setup.logoAlt')" />
        </div>
        <h2>{{ t('setup.welcome') }}</h2>
        <p class="setup-desc">{{ t('setup.firstUse') }}</p>

        <!-- 模式切换 -->
        <div class="mode-switcher">
          <button
            class="mode-btn"
            :class="{ active: setupMode === 'create' }"
            @click="setupMode = 'create'"
            :disabled="isSubmitting"
          >
            <Icon icon="mdi:plus-circle-outline" :width="20" :height="20" />
            {{ t('setup.createSystem') }}
          </button>
          <button
            class="mode-btn"
            :class="{ active: setupMode === 'import' }"
            @click="setupMode = 'import'"
            :disabled="isSubmitting"
          >
            <Icon icon="mdi:database-import-outline" :width="20" :height="20" />
            {{ t('setup.importBackup') }}
          </button>
        </div>

        <!-- 创建新系统 -->
        <form v-if="setupMode === 'create'" @submit.prevent="handleSubmit" class="setup-form">
          <div class="form-group">
            <label for="username">{{ t('setup.usernameLabel') }}</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.username }">
              <Icon icon="mdi:account" :width="18" :height="18" class="input-icon" />
              <input
                id="username"
                v-model="form.username"
                type="text"
                :placeholder="t('setup.usernamePlaceholder')"
                autocomplete="username"
                :disabled="isSubmitting"
              />
            </div>
            <span v-if="formErrors.username" class="error-text">{{ formErrors.username }}</span>
          </div>

          <div class="form-group">
            <label for="password">{{ t('setup.passwordLabel') }}</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.password }">
              <Icon icon="mdi:lock" :width="18" :height="18" class="input-icon" />
              <input
                id="password"
                v-model="form.password"
                :type="passwordVisible ? 'text' : 'password'"
                :placeholder="t('setup.passwordPlaceholder')"
                autocomplete="new-password"
                :disabled="isSubmitting"
              />
             <button type="button" class="password-toggle" @click="passwordVisible = !passwordVisible">
                <Icon :icon="passwordVisible ? 'mdi:eye-off' : 'mdi:eye'" :width="18" :height="18" />
              </button>
            </div>
            <!-- 密码强度 -->
            <div v-if="form.password" class="password-strength">
              <div class="strength-bar">
                <div
                  class="strength-fill"
                  :style="{
                    width: (passwordStrength.level / 4) * 100 + '%',
                    backgroundColor: passwordStrength.color
                  }"
                ></div>
              </div>
              <span class="strength-text" :style="{ color: passwordStrength.color }">
                {{ passwordStrength.text }}
              </span>
            </div>
            <span v-if="formErrors.password" class="error-text">{{ formErrors.password }}</span>
          </div>

          <div class="form-group">
            <label for="confirmPassword">{{ t('setup.confirmPasswordLabel') }}</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.confirmPassword }">
              <Icon icon="mdi:lock-check" :width="18" :height="18" class="input-icon" />
              <input
                id="confirmPassword"
                v-model="form.confirmPassword"
                :type="confirmPasswordVisible ? 'text' : 'password'"
                :placeholder="t('setup.confirmPasswordPlaceholder')"
                autocomplete="new-password"
                :disabled="isSubmitting"
              />
              <button type="button" class="password-toggle" @click="confirmPasswordVisible = !confirmPasswordVisible">
                <Icon :icon="confirmPasswordVisible ? 'mdi:eye-off' : 'mdi:eye'" :width="18" :height="18" />
              </button>
            </div>
            <span v-if="formErrors.confirmPassword" class="error-text">{{ formErrors.confirmPassword }}</span>
          </div>

          <button type="submit" class="submit-btn" :disabled="isSubmitting">
            <Icon v-if="isSubmitting" icon="mdi:loading" :width="20" :height="20" class="animate-spin" />
            <template v-else>{{ t('setup.startInit') }}</template>
          </button>
        </form>

        <!-- 导入备份 -->
        <div v-else class="import-section">
          <p class="import-desc">{{ t('setup.importDesc') }}</p>

          <div
            class="upload-zone"
            :class="{ 'drag-over': isDragging, 'has-file': importFile }"
            @dragover="handleDragOver"
            @dragleave="handleDragLeave"
            @drop="handleDrop"
            @click="triggerFileInput"
          >
            <template v-if="!importFile">
              <Icon icon="mdi:cloud-upload-outline" :width="48" :height="48" class="upload-icon" />
              <p class="upload-text">{{ t('setup.dragDrop') }}</p>
              <p class="upload-hint">{{ t('setup.importFileHint') }}</p>
            </template>
            <template v-else>
              <Icon icon="mdi:file-database-outline" :width="40" :height="40" class="file-icon" />
              <div class="file-info">
                <p class="file-name">{{ importFile.name }}</p>
                <p class="file-size">{{ (importFile.size / 1024 / 1024).toFixed(2) }} MB</p>
              </div>
              <button class="file-remove" @click.stop="clearImportFile">
                <Icon icon="mdi:close-circle" :width="20" :height="20" />
              </button>
            </template>
          </div>

          <input
            ref="fileInputRef"
            type="file"
            accept=".db,.sqlite,.sqlite3,.json"
            @change="handleFileSelect"
            style="display: none"
          />

          <button
            class="submit-btn import-submit"
            :disabled="!importFile || isSubmitting"
            @click="handleImport"
          >
            <Icon v-if="isSubmitting" icon="mdi:loading" :width="20" :height="20" class="animate-spin" />
            <template v-else>
              <Icon icon="mdi:restore" :width="20" :height="20" />
              {{ t('setup.startImport') }}
            </template>
          </button>
        </div>
      </div>

      <!-- 安装中 -->
      <div v-else-if="step === 'installing'" class="setup-card">
        <div class="checking-animation">
          <div class="spinner"></div>
        </div>
        <h2>{{ importFile ? t('setup.installingImport') : t('setup.installingInit') }}</h2>
        <p class="setup-desc">{{ statusMessage }}</p>
        <p class="setup-hint">{{ importFile ? t('setup.installingHintImport') : t('setup.installingHintInit') }}</p>
      </div>

      <!-- 完成 -->
      <div v-else-if="step === 'done'" class="setup-card">
        <div class="success-icon">
          <Icon icon="mdi:check-circle" :width="64" :height="64" />
        </div>
        <h2>{{ importResult ? t('setup.doneImport') : t('setup.doneInit') }}</h2>
        <p class="setup-desc">{{ statusMessage }}</p>
        <div v-if="importResult" class="import-done-info">
          <div class="info-row">
            <Icon icon="mdi:account-group" :width="18" :height="18" />
            <span>{{ t('setup.importedSpaces', { count: importResult.userCount }) }}</span>
          </div>
          <div v-if="importResult.username" class="info-row">
            <Icon icon="mdi:account-star" :width="18" :height="18" />
            <span>{{ t('setup.adminSpace', { name: importResult.username }) }}</span>
          </div>
        </div>
        <div class="redirect-hint">
          <div class="spinner-sm"></div>
          <span>{{ t('setup.redirecting') }}</span>
        </div>
      </div>

      <!-- 错误 -->
      <div v-else-if="step === 'error'" class="setup-card">
        <div class="error-icon">
          <Icon icon="mdi:alert-circle" :width="64" :height="64" />
        </div>
        <h2>{{ t('setup.errorTitle') }}</h2>
        <p class="setup-desc error-msg">{{ errorMessage }}</p>
        <div class="setup-actions">
          <button class="btn btn-secondary" @click="handleResetForm">{{ t('setup.backRetry') }}</button>
        </div>
      </div>
      </div>
    </div>

    <!-- 页脚提示 -->
    <div class="setup-footer">
      <p>{{ t('setup.footerVersion', { version: appVersion }) }}</p>
    </div>
  </div>
</template>

<style scoped>
.setup-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  transition: background 0.3s, color 0.3s;
}

/* 主容器 */
.setup-container {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
}

.setup-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 48px 40px;
  width: 100%;
  max-width: 440px;
  text-align: center;
  box-shadow: var(--shadow);
  animation: fadeInUp 0.4s ease;
}

/* 卡片容器：承载右上角语言下拉 */
.setup-card-wrap {
  position: relative;
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
}

.lang-trigger {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text-light);
  font-size: 0.8rem;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--primary);
    color: var(--primary);
  }
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.setup-logo {
  margin-bottom: 16px;
}

.setup-logo img {
  width: 72px;
  height: 72px;
}

.setup-card h2 {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 8px;
}

.setup-desc {
  color: var(--text-light);
  font-size: 0.95rem;
  margin-bottom: 32px;
  line-height: 1.5;
}

.setup-hint {
  color: var(--text-light);
  font-size: 0.85rem;
  margin-top: 12px;
}

/* 检查动画 */
.checking-animation {
  display: flex;
  justify-content: center;
  margin-bottom: 24px;
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.animate-spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 表单 */
.setup-form {
  text-align: left;
}

.form-group {
  margin-bottom: 20px;
}

.form-group label {
  display: block;
  font-size: 0.85rem;
  font-weight: 500;
  margin-bottom: 6px;
  color: var(--text-light);
}

.input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.input-wrapper .input-icon {
  position: absolute;
  left: 12px;
  color: var(--text-light);
  pointer-events: none;
}

.input-wrapper input {
  width: 100%;
  padding: 10px 40px 10px 38px;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.95rem;
  background: var(--bg-input);
  color: var(--text);
  transition: all 0.2s;
  outline: none;
}

.input-wrapper input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
}

.input-wrapper.input-error input {
  border-color: var(--danger);
}

.input-wrapper.input-error input:focus {
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15);
}

.password-toggle {
  position: absolute;
  right: 8px;
  background: transparent;
  border: none;
  color: var(--text-light);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border-radius: 4px;
  transition: all 0.2s;
}

.password-toggle:hover {
  color: var(--text);
}

.error-text {
  display: block;
  font-size: 0.8rem;
  color: var(--danger);
  margin-top: 4px;
}

/* 密码强度 */
.password-strength {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.strength-bar {
  flex: 1;
  height: 4px;
  background: var(--border);
  border-radius: 2px;
  overflow: hidden;
}

.strength-fill {
  height: 100%;
  border-radius: 2px;
  transition: all 0.3s ease;
}

.strength-text {
  font-size: 0.78rem;
  font-weight: 500;
  min-width: 40px;
  text-align: right;
}

/* 提交按钮 */
.submit-btn {
  width: 100%;
  padding: 12px;
  background: var(--primary);
  color: #fff;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.submit-btn:hover:not(:disabled) {
  background: var(--primary-hover);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
}

.submit-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

/* 成功/错误图标 */
.success-icon {
  margin-bottom: 16px;
  color: var(--success);
}

.error-icon {
  margin-bottom: 16px;
  color: var(--danger);
}

.error-msg {
  color: var(--danger);
}

/* 重定向提示 */
.redirect-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 24px;
  color: var(--text-light);
  font-size: 0.9rem;
}

.spinner-sm {
  width: 18px;
  height: 18px;
  border: 2px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

/* 操作按钮 */
.setup-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.btn {
  padding: 10px 20px;
  border: none;
  border-radius: 8px;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: var(--primary);
  color: #fff;
}

.btn-primary:hover {
  background: var(--primary-hover);
}

.btn-secondary {
  background: var(--bg-input);
  color: var(--text);
  border: 1px solid var(--border);
}

.btn-secondary:hover {
  border-color: var(--primary);
  color: var(--primary);
}

/* 页脚 */
.setup-footer {
  text-align: center;
  padding: 16px;
  color: var(--text-light);
  font-size: 0.8rem;
  border-top: 1px solid var(--border);

  p {
    margin: 0;
  }
}

/* 模式切换 */
.mode-switcher {
  display: flex;
  gap: 8px;
  margin-bottom: 24px;
}

.mode-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border: 2px solid var(--border);
  border-radius: 10px;
  background: var(--bg-input);
  color: var(--text-light);
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-btn:hover:not(:disabled) {
  border-color: var(--primary);
  color: var(--text);
}

.mode-btn.active {
  border-color: var(--primary);
  background: rgba(59, 130, 246, 0.08);
  color: var(--primary);
}

.mode-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* 导入区域 */
.import-section {
  text-align: left;
}

.import-desc {
  color: var(--text-light);
  font-size: 0.9rem;
  margin-bottom: 20px;
  line-height: 1.5;
}

.upload-zone {
  border: 2px dashed var(--border);
  border-radius: 12px;
  padding: 36px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 20px;
  position: relative;
}

.upload-zone:hover {
  border-color: var(--primary);
  background: rgba(59, 130, 246, 0.03);
}

.upload-zone.drag-over {
  border-color: var(--primary);
  background: rgba(59, 130, 246, 0.08);
  transform: scale(1.02);
}

.upload-zone.has-file {
  border-style: solid;
  border-color: var(--success);
  background: rgba(16, 185, 129, 0.05);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  text-align: left;
  cursor: default;
}

.upload-icon {
  color: var(--text-light);
  margin-bottom: 12px;
}

.upload-text {
  color: var(--text-light);
  font-size: 0.9rem;
}

.upload-hint {
  color: var(--text-light);
  font-size: 0.78rem;
  margin-top: 8px;
  opacity: 0.7;
}

.file-icon {
  color: var(--primary);
  flex-shrink: 0;
}

.file-info {
  flex: 1;
  min-width: 0;
}

.file-name {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-size {
  font-size: 0.78rem;
  color: var(--text-light);
  margin-top: 2px;
}

.file-remove {
  background: transparent;
  border: none;
  color: var(--text-light);
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  transition: all 0.2s;
  flex-shrink: 0;
}

.file-remove:hover {
  color: var(--danger);
  background: rgba(239, 68, 68, 0.1);
}

.import-submit {
  margin-top: 0;
}

/* 导入完成信息 */
.import-done-info {
  margin: 16px 0;
  padding: 12px 16px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 0;
  font-size: 0.9rem;
  color: var(--text);
}

.info-row + .info-row {
  margin-top: 6px;
}
</style>

<style>
/* Reka UI DropdownMenu 内容渲染到 body，需要全局样式 */
.lang-dropdown.reka-dropdown-content {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  padding: 4px;
  z-index: 9999;
  min-width: 140px;
  animation: langDropdownFade 0.15s ease;
}

.lang-dropdown.reka-dropdown-content:focus {
  outline: none;
}

@keyframes langDropdownFade {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.lang-dropdown-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 0.9rem;
  cursor: pointer;
  border-radius: 6px;
  text-align: left;
  transition: all 0.2s;
  outline: none;

  &:hover,
  &[data-highlighted] {
    background: var(--hover-bg);
    color: var(--primary);
  }

  &.active {
    background: rgba(59, 130, 246, 0.1);
    color: var(--primary);
    font-weight: 500;
  }
}
</style>

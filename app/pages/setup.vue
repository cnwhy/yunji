<script setup lang="ts">
import { version as pkgVersion } from '../../package.json'

const { showToast } = useToast()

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
    formErrors.username = '请输入管理员用户名'
    valid = false
  } else if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(form.username.trim())) {
    formErrors.username = '仅支持中文、英文、数字和下划线，长度2-20位'
    valid = false
  }

  if (!form.password) {
    formErrors.password = '请输入密码'
    valid = false
  } else if (form.password.length < 6) {
    formErrors.password = '密码不能少于6位'
    valid = false
  }

  if (form.password !== form.confirmPassword) {
    formErrors.confirmPassword = '两次密码输入不一致'
    valid = false
  }

  return valid
}

// 执行初始化
async function handleSubmit() {
  if (!validateForm()) return

  step.value = 'installing'
  isSubmitting.value = true
  statusMessage.value = '正在初始化系统...'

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
      statusMessage.value = '初始化成功！正在跳转...'
      // 延迟后跳转到首页
      setTimeout(() => {
        window.location.href = '/'
      }, 1500)
    } else {
      throw new Error(res.error || '初始化失败')
    }
  } catch (err: any) {
    errorMessage.value = err.message || '初始化失败，请重试'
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
  statusMessage.value = '正在导入数据...'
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
      statusMessage.value = res.message || '数据导入成功！'
      
      setTimeout(() => {    
        window.location.href = '/'
      }, 1500)

    } else {
      throw new Error(res.error || '导入失败')
    }
  } catch (err: any) {
    errorMessage.value = err.message || '导入失败，请检查备份文件'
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
  title: '初始化 - 云笈导航管理器'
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

  if (score <= 1) return { level: 1, text: '弱', color: '#ef4444' }
  if (score <= 2) return { level: 2, text: '中等', color: '#f59e0b' }
  if (score <= 3) return { level: 3, text: '强', color: '#10b981' }
  return { level: 4, text: '非常强', color: '#10b981' }
})
</script>

<template>
  <div class="setup-page">
    <!-- 主内容 -->
    <div class="setup-container">
      <!-- 初始化表单 -->
      <div v-if="step === 'form'" class="setup-card">
        <div class="setup-logo">
          <img src="/logo.svg" alt="云笈" />
        </div>
        <h2>欢迎使用云笈</h2>
        <p class="setup-desc">首次使用请选择初始化方式</p>

        <!-- 模式切换 -->
        <div class="mode-switcher">
          <button
            class="mode-btn"
            :class="{ active: setupMode === 'create' }"
            @click="setupMode = 'create'"
            :disabled="isSubmitting"
          >
            <Icon icon="mdi:plus-circle-outline" :width="20" :height="20" />
            创建新系统
          </button>
          <button
            class="mode-btn"
            :class="{ active: setupMode === 'import' }"
            @click="setupMode = 'import'"
            :disabled="isSubmitting"
          >
            <Icon icon="mdi:database-import-outline" :width="20" :height="20" />
            导入备份
          </button>
        </div>

        <!-- 创建新系统 -->
        <form v-if="setupMode === 'create'" @submit.prevent="handleSubmit" class="setup-form">
          <div class="form-group">
            <label for="username">管理员用户名</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.username }">
              <Icon icon="mdi:account" :width="18" :height="18" class="input-icon" />
              <input
                id="username"
                v-model="form.username"
                type="text"
                placeholder="输入管理员用户名"
                autocomplete="username"
                :disabled="isSubmitting"
              />
            </div>
            <span v-if="formErrors.username" class="error-text">{{ formErrors.username }}</span>
          </div>

          <div class="form-group">
            <label for="password">登录密码</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.password }">
              <Icon icon="mdi:lock" :width="18" :height="18" class="input-icon" />
              <input
                id="password"
                v-model="form.password"
                :type="passwordVisible ? 'text' : 'password'"
                placeholder="输入登录密码（至少6位）"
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
            <label for="confirmPassword">确认密码</label>
            <div class="input-wrapper" :class="{ 'input-error': formErrors.confirmPassword }">
              <Icon icon="mdi:lock-check" :width="18" :height="18" class="input-icon" />
              <input
                id="confirmPassword"
                v-model="form.confirmPassword"
                :type="confirmPasswordVisible ? 'text' : 'password'"
                placeholder="再次输入密码"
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
            <template v-else>开始初始化</template>
          </button>
        </form>

        <!-- 导入备份 -->
        <div v-else class="import-section">
          <p class="import-desc">上传之前备份的文件（.db 数据库或 .json 备份），系统将恢复所有数据</p>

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
              <p class="upload-text">拖拽文件到此处，或点击选择文件</p>
              <p class="upload-hint">支持 .db、.json 格式的备份文件</p>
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
              开始导入
            </template>
          </button>
        </div>
      </div>

      <!-- 安装中 -->
      <div v-else-if="step === 'installing'" class="setup-card">
        <div class="checking-animation">
          <div class="spinner"></div>
        </div>
        <h2>正在{{ importFile ? '导入' : '初始化' }}系统</h2>
        <p class="setup-desc">{{ statusMessage }}</p>
        <p class="setup-hint">{{ importFile ? '正在验证和恢复备份数据...' : '正在创建数据库表结构和初始数据...' }}</p>
      </div>

      <!-- 完成 -->
      <div v-else-if="step === 'done'" class="setup-card">
        <div class="success-icon">
          <Icon icon="mdi:check-circle" :width="64" :height="64" />
        </div>
        <h2>{{ importResult ? '导入成功！' : '初始化完成！' }}</h2>
        <p class="setup-desc">{{ statusMessage }}</p>
        <div v-if="importResult" class="import-done-info">
          <div class="info-row">
            <Icon icon="mdi:account-group" :width="18" :height="18" />
            <span>共导入 {{ importResult.userCount }} 个用户</span>
          </div>
          <div v-if="importResult.username" class="info-row">
            <Icon icon="mdi:account-star" :width="18" :height="18" />
            <span>管理员：{{ importResult.username }}</span>
          </div>
        </div>
        <div class="redirect-hint">
          <div class="spinner-sm"></div>
          <span>正在跳转至首页...</span>
        </div>
      </div>

      <!-- 错误 -->
      <div v-else-if="step === 'error'" class="setup-card">
        <div class="error-icon">
          <Icon icon="mdi:alert-circle" :width="64" :height="64" />
        </div>
        <h2>初始化失败</h2>
        <p class="setup-desc error-msg">{{ errorMessage }}</p>
        <div class="setup-actions">
          <button class="btn btn-secondary" @click="handleResetForm">返回重试</button>
        </div>
      </div>
    </div>

    <!-- 页脚提示 -->
    <div class="setup-footer">
      <p>云笈导航管理器 v{{ appVersion }}</p>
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

<script setup lang="ts">
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'

const { showToast } = useToast()
const { t } = useI18n()

const backupFileInput = ref<HTMLInputElement | null>(null)
const showRestoreConfirm = ref(false)
const pendingRestoreFile = ref<File | null>(null)

// 触发文件选择
function triggerFileSelect() {
  backupFileInput.value?.click()
}

// 下载数据库备份
async function handleBackup() {
  try {
    const timestamp = Date.now()
    window.open(`/api/backup?t=${timestamp}`, '_blank')
    showToast(t('manageBackup.backupStarted'))
  } catch (err: any) {
    showToast(err.message || t('manageBackup.backupFailed'), true)
  }
}

// 导出 JSON 备份（跨数据库迁移用，如迁移到 Supabase/Postgres）
async function handleJsonBackup() {
  try {
    const timestamp = Date.now()
    window.open(`/api/backup?t=${timestamp}&format=json`, '_blank')
    showToast(t('manageBackup.jsonBackupStarted'))
  } catch (err: any) {
    showToast(err.message || t('manageBackup.backupFailed'), true)
  }
}

// 恢复数据库
async function handleRestore(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]

  if (!file) return

  // 验证文件类型
  if (!/\.(db|json)$/i.test(file.name)) {
    showToast(t('manageBackup.selectFileHint'), true)
    return
  }

  // 显示确认对话框
  pendingRestoreFile.value = file
  showRestoreConfirm.value = true
}

// 确认恢复
async function confirmRestore() {
  if (!pendingRestoreFile.value) return

  const file = pendingRestoreFile.value

  try {
    const arrayBuffer = await file.arrayBuffer()

    const response = await fetch('/api/restore', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream'
      },
      body: arrayBuffer
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || t('manageBackup.restoreFailed'))
    }

    const result = await response.json()
    showToast(result.message || t('manageBackup.restoreSuccess'))

    // 清空文件输入
    if (backupFileInput.value) {
      backupFileInput.value.value = ''
    }

    // 延迟后刷新页面以重新加载数据库
    setTimeout(() => {
      window.location.reload()
    }, 1500)
  } catch (err: any) {
    showToast(err.message || t('manageBackup.restoreFailed'), true)
  } finally {
    showRestoreConfirm.value = false
    pendingRestoreFile.value = null
  }
}
</script>

<template>
  <div class="backup-section">
    <div class="backup-card">
      <div class="card-header">
        <Icon icon="mdi:download-outline" :width="20" :height="20" />
        <div class="header-text">
          <h4>{{ t('manageBackup.backupTitle') }}</h4>
          <p>{{ t('manageBackup.backupDesc') }}</p>
        </div>
      </div>
      <button class="btn btn-primary backup-btn" @click="handleBackup">
        <Icon icon="mdi:download" :width="18" :height="18" />
        <span>{{ t('manageBackup.downloadBackup') }}</span>
      </button>
      <button class="btn backup-btn json-backup-btn" @click="handleJsonBackup">
        <Icon icon="mdi:code-json" :width="18" :height="18" />
        <span>{{ t('manageBackup.exportJson') }}</span>
      </button>
    </div>

    <div class="backup-card restore-card">
      <div class="card-header">
        <Icon icon="mdi:upload-outline" :width="20" :height="20" />
        <div class="header-text">
          <h4>{{ t('manageBackup.restoreTitle') }}</h4>
          <p>{{ t('manageBackup.restoreDesc') }}</p>
        </div>
      </div>
      <button class="btn restore-btn" @click="triggerFileSelect">
        <Icon icon="mdi:upload" :width="18" :height="18" />
        <span>{{ t('manageBackup.selectFile') }}</span>
      </button>
      <input
        ref="backupFileInput"
        type="file"
        accept=".db,.json"
        class="file-input-hidden"
        @change="handleRestore"
      />
      <div class="warning-tip">
        <Icon icon="mdi:alert-outline" :width="16" :height="16" />
        <span>{{ t('manageBackup.warning') }}</span>
      </div>
    </div>

    <!-- 恢复确认对话框 -->
    <ConfirmDialog
      v-model="showRestoreConfirm"
      :title="t('manageBackup.confirmTitle')"
      :message="t('manageBackup.confirmMessage')"
      type="warning"
      :confirm-text="t('manageBackup.restore')"
      @confirm="confirmRestore"
    />
  </div>
</template>

<style scoped lang="scss">
.backup-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.backup-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
  transition: all 0.2s;

  &:hover {
    border-color: var(--primary);
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.1);
  }
}

.card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;

  svg {
    color: var(--primary);
    flex-shrink: 0;
    margin-top: 2px;
  }
}

.header-text {
  flex: 1;

  h4 {
    margin: 0 0 4px 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }

  p {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
  }
}

.backup-btn,
.restore-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  justify-content: center;
  padding: 12px;
}

.json-backup-btn {
  margin-top: 8px;
}

.restore-card {
  position: relative;
}

.file-input-hidden {
  display: none;
}

.warning-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  font-size: 13px;
  color: var(--warning);
  line-height: 1.5;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
}

@media (max-width: 768px) {
  .backup-card {
    padding: 16px;
  }

  .card-header {
    gap: 10px;
  }

  .header-text h4 {
    font-size: 14px;
  }

  .header-text p {
    font-size: 12px;
  }
}
</style>

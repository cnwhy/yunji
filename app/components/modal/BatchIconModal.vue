<script setup lang="ts">
import Dialog from '~/components/common/Dialog.vue'
import {
  runBatchIconDetection,
  saveDetectedIcons,
  type IconTaskResult,
  type IconSaveResult
} from '~/composables/useBatchIconAnalyzer'
import type { Site } from '~/types/database'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const appStore = useAppStore()
const { t } = useI18n()
const { showToast } = useToast()

const CONCURRENCY = 3

interface IconTask {
  site: Site
  url: string
}

// detecting：检测中；review：展示结果等待确认；saving：保存中
const phase = ref<'detecting' | 'review' | 'saving'>('detecting')
const stopped = ref(false)
const tasks = ref<IconTask[]>([])
const results = ref<IconTaskResult[]>([])
const selectedKeys = ref<Set<string>>(new Set())

const succeededResults = computed(() => results.value.filter(r => r.status === 'success'))
const failedResults = computed(() => results.value.filter(r => r.status === 'failed'))
const selectedCount = computed(() => selectedKeys.value.size)
const progressPercent = computed(() =>
  tasks.value.length ? Math.round((results.value.length / tasks.value.length) * 100) : 0
)

const keyOf = (r: { siteId: string; url: string }) => `${r.siteId}:${r.url}`

// 收集未配置图标的站点（每个站点取第一个有效 URL）
function collectTasks(): IconTask[] {
  const list: IconTask[] = []
  appStore.sites.forEach(site => {
    if (site.icon) return
    const url = site.site_urls?.find(u => u.url && u.url.trim())?.url
    if (url) list.push({ site, url })
  })
  return list
}

function toggleSelect(r: IconTaskResult) {
  const key = keyOf(r)
  const next = new Set(selectedKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedKeys.value = next
}

function failReason(r: IconTaskResult): string {
  return r.error === 'no_icon' ? t('batch.icon.notFound') : r.error || ''
}

// 检测阶段
async function runDetection(taskList: IconTask[]) {
  phase.value = 'detecting'
  stopped.value = false
  try {
    await runBatchIconDetection(
      taskList,
      CONCURRENCY,
      (result) => results.value.push(result),
      () => stopped.value
    )
  } finally {
    // 默认全选检测成功的项，进入确认阶段
    results.value.forEach(r => {
      if (r.status === 'success') selectedKeys.value.add(keyOf(r))
    })
    phase.value = 'review'
  }
}

// 重试失败项（检测失败 / 保存失败）：重新检测
function retryFailed() {
  if (phase.value !== 'review' || failedResults.value.length === 0) return
  const retryKeys = new Set(failedResults.value.map(keyOf))
  results.value = results.value.filter(r => r.status === 'success')
  const retryTasks = tasks.value.filter(t => retryKeys.has(`${t.site.id}:${t.url}`))
  selectedKeys.value = new Set([...selectedKeys.value].filter(k => !retryKeys.has(k)))
  runDetection(retryTasks)
}

// 保存阶段：只保存用户勾选的站点
async function saveSelected() {
  if (phase.value !== 'review' || selectedCount.value === 0) return
  const selectedResults = succeededResults.value.filter(r => selectedKeys.value.has(keyOf(r)))
  const items = selectedResults.map(r => {
    const task = tasks.value.find(t => t.site.id === r.siteId && t.url === r.url)!
    return { site: task.site, icon: r.icon! }
  })

  phase.value = 'saving'
  stopped.value = false
  let saveRes: IconSaveResult[] = []
  try {
    saveRes = await saveDetectedIcons(
      items,
      CONCURRENCY,
      () => {},
      () => stopped.value
    )
  } finally {
    const savedKeys = new Set(saveRes.filter(r => r.status === 'success').map(r => r.siteId))
    const failedSaveKeys = new Set(saveRes.filter(r => r.status === 'failed').map(r => r.siteId))
    const savedError = new Map(saveRes.filter(r => r.status === 'failed').map(r => [r.siteId, r.error]))

    // 保存成功：从结果中移除；保存失败：转为失败项（保留在列表，可重试）
    results.value = results.value.filter(r => {
      const isSelectedSuccess = r.status === 'success' && selectedKeys.value.has(keyOf(r))
      if (isSelectedSuccess && savedKeys.has(r.siteId)) {
        selectedKeys.value.delete(keyOf(r))
        return false
      }
      if (isSelectedSuccess && failedSaveKeys.has(r.siteId)) {
        r.status = 'failed'
        r.error = savedError.get(r.siteId) || 'save failed'
        selectedKeys.value.delete(keyOf(r))
      }
      return true
    })

    if (savedKeys.size > 0) {
      showToast(t('batch.icon.savedCount', { count: savedKeys.size }))
      try {
        await appStore.refreshData()
      } catch {
        // 刷新失败不影响结果展示
      }
    }
    if (failedSaveKeys.size > 0) {
      showToast(t('batch.icon.saveFailed', { count: failedSaveKeys.size }), true)
    }
    phase.value = 'review'
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    // 打开时重置并重新检测
    tasks.value = collectTasks()
    results.value = []
    selectedKeys.value = new Set()
    if (tasks.value.length === 0) {
      phase.value = 'review'
      showToast(t('batch.icon.noTasks'))
      return
    }
    runDetection(tasks.value)
  }
)

function stop() {
  stopped.value = true
}
</script>

<template>
  <Dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    :title="t('batch.icon.title')"
    :max-width="'480px'"
  >
    <div class="batch-icon-panel">
      <!-- 检测中 -->
      <template v-if="phase === 'detecting'">
        <div class="progress-row">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: progressPercent + '%' }" />
          </div>
          <span class="progress-text">{{ results.length }} / {{ tasks.length }}</span>
        </div>
        <button type="button" class="btn-secondary stop-btn" @click="stop">
          {{ t('batch.icon.stop') }}
        </button>
      </template>

      <!-- 保存中 -->
      <template v-else-if="phase === 'saving'">
        <p class="saving-tip">{{ t('batch.icon.saving') }}</p>
        <button type="button" class="btn-secondary stop-btn" @click="stop">
          {{ t('batch.icon.stop') }}
        </button>
      </template>

      <!-- 确认阶段 -->
      <template v-else>
        <template v-if="tasks.length === 0">
          <p class="empty-tip">{{ t('batch.icon.noTasks') }}</p>
        </template>
        <template v-else>
          <p class="summary">
            {{ t('batch.icon.done') }}
            <span class="summary-success">{{ t('batch.icon.successCount', { count: succeededResults.length }) }}</span>
            <span v-if="failedResults.length" class="summary-failed">
              {{ t('batch.icon.failedCount', { count: failedResults.length }) }}
            </span>
          </p>

          <!-- 成功列表（复选框确认） -->
          <div v-if="succeededResults.length" class="success-list">
            <label
              v-for="r in succeededResults"
              :key="keyOf(r)"
              class="success-item"
              :class="{ checked: selectedKeys.has(keyOf(r)) }"
            >
              <input
                type="checkbox"
                :checked="selectedKeys.has(keyOf(r))"
                @change="toggleSelect(r)"
              />
              <img class="icon-preview" :src="r.icon || undefined" alt="" referrerpolicy="no-referrer" />
              <span class="success-name" :title="r.siteName">{{ r.siteName }}</span>
            </label>
          </div>

          <!-- 失败列表 -->
          <div v-if="failedResults.length" class="fail-list">
            <div v-for="r in failedResults" :key="keyOf(r)" class="fail-item">
              <span class="fail-name" :title="r.siteName">{{ r.siteName }}</span>
              <span class="fail-reason" :title="failReason(r)">{{ failReason(r) }}</span>
            </div>
          </div>

          <div class="footer-actions">
            <button
              v-if="failedResults.length"
              type="button"
              class="btn-secondary"
              @click="retryFailed"
            >
              {{ t('batch.icon.retryFailed') }}
            </button>
            <button
              type="button"
              class="btn-primary"
              :disabled="selectedCount === 0"
              @click="saveSelected"
            >
              {{ t('batch.icon.saveSelected', { count: selectedCount }) }}
            </button>
          </div>
        </template>
      </template>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.batch-icon-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0;

  .progress-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .progress-bar {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: var(--bg-input);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    border-radius: 4px;
    background: var(--primary);
    transition: width 0.3s ease;
  }

  .progress-text {
    font-size: 13px;
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .stop-btn {
    align-self: flex-start;
  }

  .saving-tip {
    font-size: 14px;
    color: var(--text-secondary);
  }

  .empty-tip {
    color: var(--text-secondary);
    font-size: 14px;
    text-align: center;
    padding: 16px 0;
  }

  .summary {
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 10px;

    .summary-success {
      color: var(--success, #10b981);
      font-weight: 600;
    }

    .summary-failed {
      color: var(--danger, #ef4444);
      font-weight: 600;
    }
  }

  .success-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 260px;
    overflow-y: auto;
  }

  .success-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg-input);
    cursor: pointer;
    transition: border-color 0.2s;

    &:hover {
      border-color: var(--primary);
    }

    &.checked {
      border-color: var(--primary);
      background: rgba(59, 130, 246, 0.08);
    }

    input[type='checkbox'] {
      width: 15px;
      height: 15px;
      accent-color: var(--primary);
      flex-shrink: 0;
    }
  }

  .icon-preview {
    width: 24px;
    height: 24px;
    border-radius: 5px;
    object-fit: contain;
    background: var(--bg-card);
    padding: 2px;
    flex-shrink: 0;
  }

  .success-name {
    flex: 1;
    font-size: 13px;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fail-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 160px;
    overflow-y: auto;
  }

  .fail-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg-input);
    font-size: 13px;
  }

  .fail-name {
    font-weight: 500;
    color: var(--text);
    flex-shrink: 0;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fail-reason {
    flex: 1;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .footer-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
}

.btn-primary {
  padding: 7px 14px;
  border: none;
  border-radius: 8px;
  background: var(--primary);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.2s;

  &:hover:not(:disabled) {
    opacity: 0.9;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.btn-secondary {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--primary);
    color: var(--text);
  }
}
</style>

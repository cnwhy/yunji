<script setup lang="ts">
import Dialog from '~/components/common/Dialog.vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal
} from 'reka-ui'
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

// select：选择检测范围；detecting：检测中；review：展示结果等待确认；saving：保存中
const phase = ref<'select' | 'detecting' | 'review' | 'saving'>('select')
const stopped = ref(false)
const tasks = ref<IconTask[]>([])
const results = ref<IconTaskResult[]>([])
const selectedKeys = ref<Set<string>>(new Set())

// 停止信号：resolve 时正在进行的检测/保存请求立即短路，避免等网络超时
let stopResolve: (() => void) | undefined
let stopSignal: Promise<void> = Promise.resolve()

function resetStop() {
  stopped.value = false
  stopSignal = new Promise<void>(resolve => {
    stopResolve = resolve
  })
}

function stop() {
  stopped.value = true
  stopResolve?.()
}

// 检测范围：未配置图标默认选中，已配置图标默认不选
const includeUnconfigured = ref(true)
const includeConfigured = ref(false)

const unconfiguredCount = computed(
  () => appStore.sites.filter(s => !s.icon && s.site_urls?.some(u => u.url && u.url.trim())).length
)
const configuredCount = computed(
  () => appStore.sites.filter(s => s.icon && s.site_urls?.some(u => u.url && u.url.trim())).length
)

const succeededResults = computed(() => results.value.filter(r => r.status === 'success'))
const failedResults = computed(() => results.value.filter(r => r.status === 'failed' || r.status === 'skipped'))
const selectedCount = computed(() => selectedKeys.value.size)
// 检测进度（独立计数：重试失败站点时只统计本次检测的任务）
const detectTotal = ref(0)
const detectDone = ref(0)
const progressPercent = computed(() =>
  detectTotal.value ? Math.round((detectDone.value / detectTotal.value) * 100) : 0
)
// 保存进度
const saveTotal = ref(0)
const savedCount = ref(0)
const saveProgressPercent = computed(() =>
  saveTotal.value ? Math.round((savedCount.value / saveTotal.value) * 100) : 0
)
// 本次弹窗会话累计保存成功的数目（回看结果页时展示）
const totalSavedCount = ref(0)

const keyOf = (r: { siteId: string; url: string }) => `${r.siteId}:${r.url}`

// 按用户选择的检测范围收集站点（每个站点取第一个有效 URL）
function collectTasks(): IconTask[] {
  const list: IconTask[] = []
  appStore.sites.forEach(site => {
    const url = site.site_urls?.find(u => u.url && u.url.trim())?.url
    if (!url) return
    const hasIcon = !!site.icon
    if (hasIcon && !includeConfigured.value) return
    if (!hasIcon && !includeUnconfigured.value) return
    list.push({ site, url })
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
  if (r.status === 'skipped') return t('batch.icon.stopped')
  return r.error === 'no_icon' ? t('batch.icon.notFound') : r.error || ''
}

// 检测阶段
async function runDetection(taskList: IconTask[]) {
  phase.value = 'detecting'
  resetStop()
  detectTotal.value = taskList.length
  detectDone.value = 0
  try {
    await runBatchIconDetection(
      taskList,
      CONCURRENCY,
      (result) => {
        results.value.push(result)
        detectDone.value++
      },
      () => stopped.value,
      stopSignal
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

// 保存阶段：只保存用户勾选的站点；asDataUrl 为 true 时先把 http 图标转为 data URL
async function saveSelected(asDataUrl: boolean) {
  if (phase.value !== 'review' || selectedCount.value === 0) return
  const selectedResults = succeededResults.value.filter(r => selectedKeys.value.has(keyOf(r)))
  const items = selectedResults.map(r => {
    const task = tasks.value.find(t => t.site.id === r.siteId && t.url === r.url)!
    return { site: task.site, icon: r.icon! }
  })

  phase.value = 'saving'
  resetStop()
  saveTotal.value = items.length
  savedCount.value = 0
  let saveRes: IconSaveResult[] = []
  try {
    saveRes = await saveDetectedIcons(
      items,
      CONCURRENCY,
      () => savedCount.value++,
      () => stopped.value,
      asDataUrl,
      stopSignal
    )
  } finally {
    const savedKeys = new Set(saveRes.filter(r => r.status === 'success').map(r => r.siteId))
    const failedSaveKeys = new Set(saveRes.filter(r => r.status === 'failed').map(r => r.siteId))
    const savedError = new Map(saveRes.filter(r => r.status === 'failed').map(r => [r.siteId, r.error]))
    // 被停止跳过的项：保留在列表（仍选中），可再次保存
    const skippedCount = saveRes.filter(r => r.status === 'skipped').length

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
      totalSavedCount.value += savedKeys.size
      try {
        await appStore.refreshData()
      } catch {
        // 刷新失败不影响结果展示
      }
    }
    if (failedSaveKeys.size > 0) {
      showToast(t('batch.icon.saveFailed', { count: failedSaveKeys.size }), true)
    }
    if (skippedCount > 0) {
      showToast(t('batch.icon.saveStopped', { count: skippedCount }))
    }
    phase.value = 'review'
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    // 打开时重置状态，等待用户选择范围后手动开始检测
    phase.value = 'select'
    tasks.value = []
    results.value = []
    selectedKeys.value = new Set()
    totalSavedCount.value = 0
  }
)

// 用户点击"开始检测"后按所选范围收集站点并检测
async function startDetection() {
  if (!includeUnconfigured.value && !includeConfigured.value) return
  const list = collectTasks()
  results.value = []
  selectedKeys.value = new Set()
  if (list.length === 0) {
    tasks.value = []
    phase.value = 'review'
    showToast(t('batch.icon.noTasks'))
    return
  }
  tasks.value = list
  runDetection(list)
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
      <!-- 选择检测范围 -->
      <template v-if="phase === 'select'">
        <p class="scope-title">{{ t('batch.icon.scopeTitle') }}</p>
        <label class="scope-item">
          <input type="checkbox" v-model="includeUnconfigured" />
          <span>{{ t('batch.icon.scopeUnconfigured', { count: unconfiguredCount }) }}</span>
        </label>
        <label class="scope-item">
          <input type="checkbox" v-model="includeConfigured" />
          <span>{{ t('batch.icon.scopeConfigured', { count: configuredCount }) }}</span>
        </label>
        <div class="footer-actions">
          <button
            type="button"
            class="btn-primary"
            :disabled="!includeUnconfigured && !includeConfigured"
            @click="startDetection"
          >
            {{ t('batch.icon.startDetection') }}
          </button>
        </div>
      </template>

      <!-- 检测中 -->
      <template v-else-if="phase === 'detecting'">
        <p class="phase-tip">{{ t('batch.icon.detecting') }}</p>
        <div class="progress-row">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: progressPercent + '%' }" />
          </div>
          <span class="progress-text">{{ detectDone }} / {{ detectTotal }}</span>
        </div>
        <button type="button" class="btn-secondary stop-btn" @click="stop">
          {{ t('batch.icon.stop') }}
        </button>
      </template>

      <!-- 保存中 -->
      <template v-else-if="phase === 'saving'">
        <p class="phase-tip">{{ t('batch.icon.saving') }}</p>
        <div class="progress-row">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: saveProgressPercent + '%' }" />
          </div>
          <span class="progress-text">{{ savedCount }} / {{ saveTotal }}</span>
        </div>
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
            <span v-if="totalSavedCount" class="summary-saved">
              {{ t('batch.icon.savedCount', { count: totalSavedCount }) }}
            </span>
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
            <div class="save-split">
              <button
                type="button"
                class="btn-primary"
                :disabled="selectedCount === 0"
                @click="saveSelected(false)"
              >
                {{ t('batch.icon.saveSelected', { count: selectedCount }) }}
              </button>
              <DropdownMenuRoot>
                <DropdownMenuTrigger as-child>
                  <button
                    type="button"
                    class="btn-primary save-arrow"
                    :disabled="selectedCount === 0"
                    :title="t('batch.icon.saveAsDataUrl')"
                  >
                    <Icon icon="mdi:chevron-down" :width="14" :height="14" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent
                    class="batch-save-dropdown reka-dropdown-content"
                    :side-offset="4"
                    align="end"
                    :collision-padding="8"
                  >
                    <DropdownMenuItem class="batch-save-item" @select="saveSelected(true)">
                      <Icon icon="mdi:swap-horizontal" :width="14" :height="14" />
                      <span>{{ t('batch.icon.saveAsDataUrl') }}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenuPortal>
              </DropdownMenuRoot>
            </div>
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

  .phase-tip {
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
  }

  .scope-title {
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
  }

  .scope-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg-input);
    font-size: 13px;
    color: var(--text);
    cursor: pointer;
    transition: border-color 0.2s;

    &:hover {
      border-color: var(--primary);
    }

    input[type='checkbox'] {
      width: 15px;
      height: 15px;
      accent-color: var(--primary);
      flex-shrink: 0;
    }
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

    .summary-saved {
      color: var(--primary);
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

  .save-split {
    display: inline-flex;
    align-items: stretch;

    .btn-primary {
      border-radius: 8px 0 0 8px;
      padding-right: 10px;
    }

    .save-arrow {
      border-radius: 0 8px 8px 0;
      border-left: 1px solid rgba(255, 255, 255, 0.25);
      padding: 7px 5px;
    }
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

<style lang="scss">
/* Reka UI DropdownMenu 内容渲染到 body，需要全局样式 */
.batch-save-dropdown.reka-dropdown-content {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  padding: 4px;
  z-index: 9999;
  min-width: 170px;
  animation: batchSaveFade 0.15s ease;
}

.batch-save-dropdown.reka-dropdown-content:focus {
  outline: none;
}

.batch-save-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
  outline: none;

  &:hover,
  &:focus-visible {
    background: var(--bg-input);
  }
}

@keyframes batchSaveFade {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>

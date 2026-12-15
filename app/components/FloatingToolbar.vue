<script setup lang="ts">
defineProps<{
  searching?: boolean
}>()

const appStore = useAppStore()
const { showToast } = useToast()
const { t } = useI18n()

const { allTitleVisible, allViewMode, toggleAllTitles, toggleAllViewModes } = useCategoryBatchActions(() => appStore.categories)
const { preferBrowser } = useIconSourceSettings()
const { isCheckingCors, toggleIconSourceWithCheck } = useIconSourceToggle()
const { autoDetect, setAutoDetect } = useLatencySettings()

const expanded = ref(false)
const containerRef = ref<HTMLElement | null>(null)

const hasCategories = computed(() => appStore.categories.length > 0)

// 图标来源按钮提示：说明图标由谁获取 + 点击后的切换动作
const iconSourceTitle = computed(() => {
  if (isCheckingCors.value) return t('manageSettings.checkingCors')
  return preferBrowser.value ? t('toolbar.iconSourceBrowser') : t('toolbar.iconSourceServer')
})

function toggleAutoDetectWithToast() {
  setAutoDetect(!autoDetect.value)
  showToast(autoDetect.value ? t('manageSettings.latencyOn') : t('manageSettings.latencyOff'))
}

// 点击工具条外部时收起
// 用 mousedown 而非 click 判定：按下瞬间目标元素必然还在容器内，
// 避免按钮点击触发的重渲染把目标移出容器、click 冒泡到 document 时误判为外部点击；
// 也避免"按下在工具条内、拖出一点再松开"时 click 落在公共祖先上导致的误收起。
function onDocMousedown(e: MouseEvent) {
  if (!expanded.value) return
  if (containerRef.value && !containerRef.value.contains(e.target as Node)) {
    expanded.value = false
  }
}
onMounted(() => document.addEventListener('mousedown', onDocMousedown))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocMousedown))
</script>

<template>
  <div ref="containerRef" class="floating-toolbar" :class="{ expanded }">
    <!-- 状态表达约定：图标随状态切换的按钮，靠图标本身表达状态，不再叠激活底色；
         图标固定不变的按钮，才用 .active 底色表达状态。 -->
    <div v-if="expanded" class="toolbar-panel">
      <button
        type="button"
        class="toolbar-btn"
        :aria-pressed="allTitleVisible !== false"
        :disabled="searching || !hasCategories"
        :title="allTitleVisible === true ? t('manage.allHideTitles') : t('manage.allShowTitles')"
        @click="toggleAllTitles"
      >
        <Icon :icon="allTitleVisible === false ? 'mdi:eye-off' : 'mdi:eye'" :width="16" :height="16" />
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :aria-pressed="allViewMode === 'compact'"
        :disabled="!hasCategories"
        :title="allViewMode === 'compact' ? t('manage.allToNormal') : t('manage.allToCompact')"
        @click="toggleAllViewModes"
      >
        <Icon :icon="allViewMode === 'compact' ? 'mdi:view-list' : 'mdi:view-grid'" :width="16" :height="16" />
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :aria-pressed="preferBrowser"
        :disabled="isCheckingCors"
        :title="iconSourceTitle"
        @click="toggleIconSourceWithCheck"
      >
        <Icon :icon="preferBrowser ? 'mdi:web' : 'mdi:server'" :width="16" :height="16" />
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: autoDetect }"
        :aria-pressed="autoDetect"
        :title="autoDetect ? t('manageSettings.clickDisableLatency') : t('manageSettings.clickEnableLatency')"
        @click="toggleAutoDetectWithToast"
      >
        <Icon icon="mdi:speedometer" :width="16" :height="16" />
      </button>
    </div>
    <button
      type="button"
      class="toolbar-fab"
      :class="{ expanded }"
      :title="t('toolbar.title')"
      @click="expanded = !expanded"
    >
      <Icon :icon="expanded ? 'mdi:close' : 'mdi:tune-variant'" :width="18" :height="18" />
    </button>
  </div>
</template>

<style scoped lang="scss">
.floating-toolbar {
  position: fixed;
  right: 8px;
  bottom: 8px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  user-select: none;
  -webkit-user-select: none;
}

.toolbar-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 2px;
  animation: toolbarPop 0.15s ease-out;
}

.toolbar-btn {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: var(--bg-card-alpha);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: var(--hover-bg);
    color: var(--text);
  }

  /* 仅图标固定不变、无法自表达状态的按钮使用（当前为延迟检测开关） */
  &.active {
    background: color-mix(in srgb, var(--primary) 80%, transparent);
    color: #fff;
  }

  &.active:hover:not(:disabled) {
    background: var(--primary);
    color: #fff;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.toolbar-fab {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: var(--primary);
  color: #fff;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(59, 130, 246, 0.35);
  transition: all 0.2s;

  &:hover {
    transform: scale(1.05);
  }

  &.expanded {
    background: var(--text-secondary);
  }
}

@keyframes toolbarPop {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 移动端：展开后变为底部吸顶条 */
@media (max-width: 768px) {
  .floating-toolbar.expanded {
    right: 0;
    left: 0;
    bottom: 0;
    width: 100%;
    align-items: stretch;

    .toolbar-fab {
      display: none;
    }

    .toolbar-panel {
      flex-direction: row;
      justify-content: space-around;
      gap: 4px;
      padding: 6px 10px;
      padding-bottom: calc(6px + env(safe-area-inset-bottom));
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 14px 14px 0 0;
      border-bottom: none;
      box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.15);
    }
  }
}
</style>

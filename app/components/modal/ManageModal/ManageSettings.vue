<script setup lang="ts">
import IconifyPicker from '~/components/common/IconifyPicker.vue'
import type { SiteSettings } from '~/types/database'
import type { MessageKey } from '~/i18n'
import Layout from './ManageContentLayout.vue'
// 内置背景图片列表（由 scripts/generate-bg-images.mjs 自动生成）
import builtinImages from '~/data/bg-images.json'
import { useIconSourceSettings } from '~/composables/useIconSourceSettings'
import { useLatencySettings, isValidPingInterval, MIN_PING_INTERVAL, MAX_PING_INTERVAL } from '~/composables/useLatencySettings'

const { showToast } = useToast()
const appStore = useAppStore()
const { t } = useI18n()
const { settings: siteSettings, updateSiteSettings, resetSiteSettings } = useSiteSettings()
const { theme } = useTheme()
// 图标获取来源偏好（仅存浏览器本地）
const { preferBrowser, togglePreferBrowser } = useIconSourceSettings()
const { checkCrossOriginAllowed } = useBrowserIconFetcher()
// 延迟检测配置（仅存浏览器本地，即时生效）
const {
  enabled: latencyEnabled,
  toggleEnabled: toggleLatency,
  autoDetect,
  autoRefresh,
  refreshInterval,
  setAutoDetect,
  setAutoRefresh,
  setRefreshInterval
} = useLatencySettings()
const intervalInput = ref(String(refreshInterval.value))
watch(refreshInterval, (v) => { intervalInput.value = String(v) })
const validPingInterval = computed(() => isValidPingInterval(intervalInput.value))

function handleIntervalChange() {
  if (isValidPingInterval(intervalInput.value)) {
    setRefreshInterval(Number(intervalInput.value))
  } else {
    showToast(t('manageSettings.pingIntervalHint', { min: MIN_PING_INTERVAL, max: MAX_PING_INTERVAL }), true)
    intervalInput.value = String(refreshInterval.value)
  }
}

function handleToggleLatency() {
  toggleLatency()
  showToast(latencyEnabled.value ? t('manageSettings.latencyOn') : t('manageSettings.latencyOff'))
}

// 开启浏览器端优先前，检测浏览器侧是否已放开跨域
const isCheckingCors = ref(false)

async function handleToggleIconSource() {
  if (isCheckingCors.value) return

  if (preferBrowser.value) {
    togglePreferBrowser(false)
    showToast(t('manageSettings.switchedServer'))
    return
  }

  isCheckingCors.value = true
  try {
    const allowed = await checkCrossOriginAllowed()
    if (!allowed) {
      showToast(t('manageSettings.corsRequired'), true)
      return
    }
    togglePreferBrowser(true)
    showToast(t('manageSettings.browserEnabled'))
  } finally {
    isCheckingCors.value = false
  }
}

// 保存打开时的原始主题，关闭时还原
const savedTheme = ref(theme.value)

// 背景颜色预设（半透明叠加色）
const bgColorPresets = computed(() => [
  { value: '', name: t('manageSettings.bgPresetAuto') },
  { value: 'transparent', name: t('manageSettings.bgPresetTransparent') },
  { value: 'rgba(15, 23, 42, 0.6)', name: t('manageSettings.bgPresetDark') },
  { value: 'rgba(30, 41, 59, 0.5)', name: t('manageSettings.bgPresetNavy') },
  { value: 'rgba(0, 0, 0, 0.4)', name: t('manageSettings.bgPresetBlack') },
  { value: 'rgba(255, 255, 255, 0.2)', name: t('manageSettings.bgPresetLight') },
  { value: 'rgba(59, 130, 246, 0.15)', name: t('color.blue') },
  { value: 'rgba(139, 92, 246, 0.15)', name: t('color.purple') }
])

// ============ 背景图片设置 ============
// 系统设置表单
const settingsForm = ref<SiteSettings>({ ...siteSettings.value })

const isSavingSettings = ref(false)

// 亮/暗背景配置 tab，切换时同步系统主题以便预览
const bgThemeTab = ref<'light' | 'dark'>(theme.value)


// 保存已保存快照，用于判断是否有未保存的更改
const savedSnapshot = ref<SiteSettings>({ ...siteSettings.value })

// 获取当前 tab 对应的表单字段路径
const currentBgImage = computed({
  get: () => bgThemeTab.value === 'dark' ? settingsForm.value.bg_image_dark : settingsForm.value.bg_image,
  set: (val) => { if (bgThemeTab.value === 'dark') { settingsForm.value.bg_image_dark = val } else { settingsForm.value.bg_image = val } }
})
const currentBgColor = computed({
  get: () => bgThemeTab.value === 'dark' ? settingsForm.value.bg_color_dark : settingsForm.value.bg_color,
  set: (val) => { if (bgThemeTab.value === 'dark') { settingsForm.value.bg_color_dark = val } else { settingsForm.value.bg_color = val } }
})

// 背景模式（根据当前 tab 的 bg_image 动态计算）
const _currentBgMode = computed(() => resolveBgMode(currentBgImage.value))
let _asyncMode = true;
const currentBgMode = ref('none')

watch(() => _currentBgMode.value, (val) => {
  if (_asyncMode) {
    currentBgMode.value = val
  }
})

// 背景模式选项
const bgModes = computed(() => [
  { value: 'none' as const, label: t('manageSettings.modeNone'), icon: 'mdi:close-circle-outline' },
  { value: 'builtin' as const, label: t('manageSettings.modeBuiltin'), icon: 'mdi:image-multiple-outline' },
  { value: 'url' as const, label: t('manageSettings.modeUrl'), icon: 'mdi:link-variant' },
  { value: 'upload' as const, label: t('manageSettings.modeUpload'), icon: 'mdi:cloud-upload-outline' }
])

watch(bgThemeTab, (val) => {
  theme.value = val
  // currentBgMode.value = resolveBgMode(currentBgImage.value)
  // nextTick(() => {
  //   currentBgMode.value = resolveBgMode(currentBgImage.value)
  // })
}, { immediate: true })

// 表单变化时实时预览（临时更新 siteSettings，驱动 useHead 渲染 CSS 变量）
watch(() => settingsForm.value.bg_image, (val) => {
  siteSettings.value.bg_image = val
})
watch(() => settingsForm.value.bg_color, (val) => {
  siteSettings.value.bg_color = val
})
watch(() => settingsForm.value.bg_image_dark, (val) => {
  siteSettings.value.bg_image_dark = val
})
watch(() => settingsForm.value.bg_color_dark, (val) => {
  siteSettings.value.bg_color_dark = val
})

// 监听 siteSettings 变化，同步到本地表单
watch(() => siteSettings.value, (newVal) => {
  settingsForm.value = { ...newVal }
}, { immediate: true, deep: true })

// 是否有未保存的更改
const hasChanges = computed(() =>
  settingsForm.value.site_name !== savedSnapshot.value.site_name ||
  settingsForm.value.site_icon !== savedSnapshot.value.site_icon ||
  settingsForm.value.bg_image !== savedSnapshot.value.bg_image ||
  settingsForm.value.bg_color !== savedSnapshot.value.bg_color ||
  settingsForm.value.bg_image_dark !== savedSnapshot.value.bg_image_dark ||
  settingsForm.value.bg_color_dark !== savedSnapshot.value.bg_color_dark
)

// 保存系统设置
async function handleSaveSettings() {
  isSavingSettings.value = true
  try {
    await updateSiteSettings({
      site_name: settingsForm.value.site_name.trim(),
      site_icon: settingsForm.value.site_icon,
      bg_image: settingsForm.value.bg_image,
      bg_color: settingsForm.value.bg_color,
      bg_image_dark: settingsForm.value.bg_image_dark,
      bg_color_dark: settingsForm.value.bg_color_dark
    })
    showToast(t('manageSettings.settingsSaved'))
    // 同步切换空间列表里「我的空间」的显示名称
    if (appStore.sessionUser) {
      appStore.sessionUser.site_name = settingsForm.value.site_name.trim()
    }
    // savedBgImage.value = settingsForm.value.bg_image
    savedSnapshot.value = { ...settingsForm.value }
  } catch (err: any) {
    showToast(err.data?.message || err.message || t('common.saveFailed'), true)
  } finally {
    isSavingSettings.value = false
  }
}

// 重置设置：还原表单到已保存状态
function handleResetSettings() {
  siteSettings.value = { ...savedSnapshot.value }
}

// 关闭/切换 tab 时还原背景到已保存状态，并还原主题
onUnmounted(() => {
  // debugger;
  handleResetSettings()
  nextTick(() => {
    theme.value = savedTheme.value
  })
})

// 根据 bg_image 值计算当前模式
function resolveBgMode(val: string): 'none' | 'builtin' | 'url' | 'upload' {
  console.log('resolveBgMode', val)
  if (!val) return 'none'
  if (val.startsWith('/bg-images/')) return 'builtin'
  if (val.startsWith('/uploads/')) return 'upload'
  return 'url'
}

// 切换背景模式
function handleBgModeChange(mode: 'none' | 'builtin' | 'url' | 'upload') {
  _asyncMode = false;
  currentBgMode.value = mode;
  const activeMode = resolveBgMode(currentBgImage.value)
  if (mode === 'none') {
    currentBgImage.value = ''
  } else if (mode === 'builtin' && activeMode !== 'builtin') {
    // 如果当前没有选中内置图片，默认选第一张
    currentBgImage.value = builtinImages[0]!.url
  } else if (mode === 'url' && activeMode !== 'url') {
    // 切换到URL模式，如果当前是内置或上传图片则清空
    currentBgImage.value = ''
  } else if (mode === 'upload' && activeMode !== 'upload') {
    // 切换到上传模式，如果当前是内置图片则清空
    currentBgImage.value = ''
  }
  nextTick(() => {
    _asyncMode = true;
  })
}

// 选择内置背景
function selectBuiltinBg(url: string) {
  currentBgImage.value = url
}

// 内置背景图名称按当前语言显示
const bgNameKeys: Record<string, string> = {
  '热气球': 'manageSettings.bgHotAirBalloon',
  '木纹': 'manageSettings.bgWood',
  '星球': 'manageSettings.bgPlanet',
  '猫咪': 'manageSettings.bgCat',
  '地球': 'manageSettings.bgGlobe',
  '夜景': 'manageSettings.bgNightView'
}
const bgNameOf = (name: string): string => {
  const key = bgNameKeys[name]
  return key ? t(key as MessageKey) : name
}

// 文件上传
const fileInputRef = ref<HTMLInputElement | null>(null)
const isUploading = ref(false)

async function handleFileUpload(event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.files || !input.files[0]) return

  const file = input.files[0]

  // 前端验证
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    showToast(t('manageSettings.imageFormatError'), true)
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    showToast(t('manageSettings.imageSizeError'), true)
    return
  }

  isUploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)

    const result = await $fetch<{ url: string; filename: string }>('/api/upload-image', {
      method: 'POST',
      body: formData
    })

    currentBgImage.value = result.url
    showToast(t('manageSettings.uploadSuccess'))
  } catch (err: any) {
    showToast(err.data?.message || err.message || t('manageSettings.uploadFailed'), true)
  } finally {
    isUploading.value = false
    if (input) input.value = ''
  }
}
</script>

<template>
  <Layout>
    <!-- <template #header>系统设置</template> -->
    <template #default>
      <div class="settings-form">
        <p class="form-hint-text">
          {{ t('manageSettings.scopeHint') }}
        </p>
        <div :style="{ display: 'flex', gap: '8px' }">
          <div class="form-group">
            <label>
              <Icon icon="mdi:web" :width="16" :height="16" />
              <span>{{ t('manageSettings.spaceName') }}</span>
            </label>
            <input v-model="settingsForm.site_name" type="text" :placeholder="t('app.name')" class="settings-input" />
            <!-- <p class="form-hint-text">设置站点名称，将显示在浏览器标签页和页面标题中</p> -->
          </div>

          <!-- <div class="form-group">
              <label>
                <Icon icon="mdi:image-outline" :width="16" :height="16" />
                <span>站点图标</span>
              </label>
              <div class="icon-picker-row">
                <IconifyPicker v-model="settingsForm.site_icon">
                  <template #trigger="{ openModal }">
                    <button @click="openModal" class="icon-picker-btn" type="button">
                      <template v-if="settingsForm.site_icon">
                        <Icon :icon="settingsForm.site_icon" :width="20" :height="20" />
                      </template>
<template v-else>
                        <img src="/logo.svg" alt="默认图标" class="default-logo-preview" />
                      </template>
<span>{{ settingsForm.site_icon ? '更换图标' : '选择图标' }}</span>
</button>
</template>
</IconifyPicker>
<button v-if="settingsForm.site_icon" class="btn-icon-sm" @click="settingsForm.site_icon = ''" title="恢复默认图标">
  <Icon icon="mdi:restore" :width="16" :height="16" />
</button>
</div>
</div> -->
        </div>


        <div class="form-group">
          <label>
            <Icon icon="mdi:wallpaper" :width="16" :height="16" />
            <span>{{ t('manageSettings.pageBackground') }}</span>
          </label>

          <!-- 亮/暗主题切换 -->
          <div class="bg-theme-tabs">
            <button class="bg-theme-tab" :class="{ active: bgThemeTab === 'light' }" @click="bgThemeTab = 'light'"
              type="button">
              <Icon icon="mdi:white-balance-sunny" :width="14" :height="14" />
              <span>{{ t('manageSettings.bgLight') }}</span>
            </button>
            <button class="bg-theme-tab" :class="{ active: bgThemeTab === 'dark' }" @click="bgThemeTab = 'dark'"
              type="button">
              <Icon icon="mdi:moon-waning-crescent" :width="14" :height="14" />
              <span>{{ t('manageSettings.bgDark') }}</span>
            </button>
          </div>

          <!-- 背景模式选择 -->
          <div class="bg-mode-selector">
            <button v-for="mode in bgModes" :key="mode.value" class="bg-mode-btn"
              :class="{ active: currentBgMode === mode.value }" @click="handleBgModeChange(mode.value)" type="button">
              <Icon :icon="mode.icon" :width="16" :height="16" />
              <span>{{ mode.label }}</span>
            </button>
          </div>

          <!-- 无背景 -->
          <div v-if="currentBgMode === 'none'" class="bg-mode-content"></div>

          <!-- 内置背景 -->
          <div v-if="currentBgMode === 'builtin'" class="bg-mode-content">
            <div class="builtin-bg-grid">
              <div v-for="img in builtinImages" :key="img.url" class="builtin-bg-item"
                :class="{ active: currentBgImage === img.url }" @click="selectBuiltinBg(img.url)">
                <img :src="img.url" :alt="img.name" />
                <span class="builtin-bg-name">{{ bgNameOf(img.name) }}</span>
              </div>
            </div>
          </div>

          <!-- URL地址 -->
          <div v-if="currentBgMode === 'url'" class="bg-mode-content">
            <input v-model="currentBgImage" type="text" :placeholder="t('manageSettings.bgUrlPlaceholder')"
              class="settings-input" />
          </div>

          <!-- 上传图片 -->
          <div v-if="currentBgMode === 'upload'" class="bg-mode-content">
            <div class="upload-area" @click="fileInputRef?.click()">
              <input ref="fileInputRef" type="file" accept="image/jpeg,image/png,image/gif,image/webp"
                class="file-input-hidden" @change="handleFileUpload" />
              <template v-if="isUploading">
                <Icon icon="mdi:loading" :width="28" :height="28" class="rotating" />
                <span>{{ t('manageSettings.uploading') }}</span>
              </template>
              <template v-else-if="currentBgImage && currentBgMode === 'upload'">
                <img :src="currentBgImage" class="upload-preview" />
                <span class="upload-action-text">{{ t('manageSettings.clickChangeImage') }}</span>
              </template>
              <template v-else>
                <Icon icon="mdi:cloud-upload-outline" :width="32" :height="32" />
                <span>{{ t('manageSettings.clickUploadBg') }}</span>
                <span class="upload-hint">{{ t('manageSettings.uploadHint') }}</span>
              </template>
            </div>
          </div>
        </div>

        <div v-if="currentBgMode !== 'none'" class="form-group">
          <label>
            <Icon icon="mdi:palette-outline" :width="16" :height="16" />
            <span>{{ bgThemeTab === 'dark' ? t('manageSettings.overlayDark') : t('manageSettings.overlayLight') }}</span>
          </label>
          <div class="bg-color-row">
            <div class="bg-color-input-wrapper">
              <input v-model="currentBgColor" type="text" :placeholder="t('manageSettings.overlayPlaceholder')"
                class="settings-input bg-color-input" />
            </div>
            <div class="bg-color-presets">
              <button v-for="c in bgColorPresets" :key="c.value" class="bg-color-swatch"
                :class="{ active: currentBgColor === c.value }" :style="{ backgroundColor: c.value }" :title="c.name"
                @click="currentBgColor = c.value" />
            </div>
          </div>
          <p class="form-hint-text">{{ t('manageSettings.overlayHint') }}</p>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:link-variant" :width="16" :height="16" />
            <span>{{ t('manageSettings.iconSource') }}</span>
          </label>
          <div class="pref-row">
            <div class="pref-text">
              <span class="pref-name">
                {{ t('manageSettings.preferBrowser') }}
                <em class="pref-badge">{{ preferBrowser ? t('manageSettings.badgeBrowser') : t('manageSettings.badgeServer') }}</em>
              </span>
              <p class="form-hint-text">
                {{ t('manageSettings.iconSourceDesc1') }}
              </p>
              <p class="form-hint-text">
                {{ t('manageSettings.iconSourceDesc2') }}
              </p>
            </div>
            <button
              type="button"
              class="switch"
              :class="{ active: preferBrowser }"
              role="switch"
              :aria-checked="preferBrowser"
              :disabled="isCheckingCors"
              :title="isCheckingCors ? t('manageSettings.checkingCors') : preferBrowser ? t('manageSettings.switchToServer') : t('manageSettings.switchToBrowser')"
              @click="handleToggleIconSource"
            >
              <span class="switch-thumb" />
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:speedometer" :width="16" :height="16" />
            <span>{{ t('manageSettings.latency') }}</span>
          </label>
          <div class="pref-row">
            <div class="pref-text">
              <span class="pref-name">
                {{ t('manageSettings.autoLatency') }}
                <em class="pref-badge">{{ latencyEnabled ? t('manageSettings.enabled') : t('manageSettings.disabled') }}</em>
              </span>
              <p class="form-hint-text">
                {{ t('manageSettings.latencyDesc') }}
              </p>
              <p class="form-hint-text">{{ t('manageSettings.localOnly') }}</p>
            </div>
            <button
              type="button"
              class="switch"
              :class="{ active: latencyEnabled }"
              role="switch"
              :aria-checked="latencyEnabled"
              :title="latencyEnabled ? t('manageSettings.clickDisableLatency') : t('manageSettings.clickEnableLatency')"
              @click="handleToggleLatency"
            >
              <span class="switch-thumb" />
            </button>
          </div>
        </div>

        <div class="form-group ping-settings">
          <p class="form-hint-text">{{ t('manageSettings.pingScopeHint') }}</p>
          <div class="ping-option-row">
            <label for="ping-auto-detect">{{ t('manageSettings.pingAutoDetect') }}</label>
            <button id="ping-auto-detect" type="button" class="switch" role="switch"
              :class="{ active: autoDetect }" :aria-checked="autoDetect"
              :aria-label="t('manageSettings.pingAutoDetect')" @click="setAutoDetect(!autoDetect)">
              <span class="switch-thumb" />
            </button>
          </div>
          <div class="ping-option-row">
            <label for="ping-auto-refresh">{{ t('manageSettings.pingAutoRefresh') }}</label>
            <button id="ping-auto-refresh" type="button" class="switch" role="switch"
              :class="{ active: autoRefresh }" :aria-checked="autoRefresh"
              :aria-label="t('manageSettings.pingAutoRefresh')" @click="setAutoRefresh(!autoRefresh)">
              <span class="switch-thumb" />
            </button>
          </div>
          <div class="ping-option-row">
            <label for="ping-refresh-interval">{{ t('manageSettings.pingRefreshInterval') }}</label>
            <input id="ping-refresh-interval" v-model="intervalInput" type="number" class="settings-input ping-interval"
              :min="MIN_PING_INTERVAL" :max="MAX_PING_INTERVAL" step="1"
              :disabled="!autoRefresh" :aria-invalid="!validPingInterval"
              aria-describedby="ping-interval-hint" @change="handleIntervalChange" />
          </div>
          <p id="ping-interval-hint" class="form-hint-text">
            {{ t('manageSettings.pingIntervalHint', { min: MIN_PING_INTERVAL, max: MAX_PING_INTERVAL }) }}
          </p>
        </div>

        <!-- <div class="settings-preview">
          <div class="preview-label">
            <Icon icon="mdi:eye-outline" :width="14" :height="14" />
            <span>预览效果</span>
          </div>
          <div class="preview-card">
            <template v-if="settingsForm.site_icon">
              <Icon :icon="settingsForm.site_icon" :width="24" :height="24" />
            </template>
            <template v-else>
              <img src="/logo.svg" alt="默认" class="preview-logo" />
            </template>
            <span class="preview-name">{{ settingsForm.site_name || '空间名称' }}</span>
          </div>
        </div> -->
      </div>
    </template>
    <template #footer>

      <div class="settings-actions">
        <button class="btn btn-reset" @click="handleResetSettings" :disabled="!hasChanges">
          <Icon icon="mdi:restore" :width="18" :height="18" />
          <span>{{ t('common.reset') }}</span>
        </button>
        <button class="btn btn-primary" @click="handleSaveSettings" :disabled="isSavingSettings">
          <Icon v-if="isSavingSettings" icon="mdi:loading" :width="18" :height="18" class="rotating" />
          <Icon v-else icon="mdi:check" :width="18" :height="18" />
          <span>{{ isSavingSettings ? t('common.saving') : t('manageSettings.saveSettings') }}</span>
        </button>
      </div>
    </template>
  </Layout>

</template>

<style scoped lang="scss">
.settings-section {
  display: flex;
  flex-direction: column;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.settings-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text);
  font-size: 14px;
  transition: all 0.2s;
  box-sizing: border-box;

  &:focus {
    outline: none;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
  }
}

.form-hint-text {
  font-size: 12px;
  color: var(--text-light);
  margin: 0;
  line-height: 1.4;
}

/* 图标获取方式开关 */
.pref-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-input);
}

.ping-option-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  label { margin: 0; }

  .ping-interval {
    width: 96px;
    padding: 6px 10px;
    flex-shrink: 0;

    &:disabled { opacity: 0.5; }
    &[aria-invalid="true"] { border-color: var(--danger, #dc2626); }
  }
}

.pref-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.pref-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.pref-badge {
  font-style: normal;
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--primary);
  background: rgba(59, 130, 246, 0.12);
}

.switch {
  flex-shrink: 0;
  width: 42px;
  height: 24px;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: var(--border);
  cursor: pointer;
  transition: background 0.2s;
  position: relative;
  margin-top: 2px;

  .switch-thumb {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: transform 0.2s;
  }

  &.active {
    background: var(--primary);

    .switch-thumb {
      transform: translateX(18px);
    }
  }

  &:disabled {
    cursor: progress;
    opacity: 0.7;
  }
}

.icon-picker-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.icon-picker-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  color: var(--text);
  font-size: 14px;

  &:hover {
    border-color: var(--primary);
    background: var(--hover-bg);
  }
}

.default-logo-preview {
  width: 20px;
  height: 20px;
}

.btn-icon-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-light);
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;

  &:hover {
    border-color: var(--danger);
    color: var(--danger);
    background: rgba(239, 68, 68, 0.05);
  }
}

.settings-preview {
  margin-top: 4px;
}

.preview-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-light);
  margin-bottom: 10px;
}

.preview-card {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.preview-logo {
  width: 24px;
  height: 24px;
}

.preview-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
}

.save-settings-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  justify-content: center;
  padding: 12px;
  margin-top: 20px;
  font-weight: 600;
}

/* 按钮组 */
.settings-actions {
  display: flex;
  gap: 8px;
  margin-top: 20px;

  .btn {
    flex: 1;
    justify-content: center;
    padding: 12px;
    font-weight: 600;
  }
}

.btn-reset {
  background: var(--bg-input);
  color: var(--text);
  border: 1px solid var(--border);

  &:hover:not(:disabled) {
    background: var(--hover-bg);
    border-color: var(--text-light);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

/* 背景颜色设置 */
.bg-color-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bg-color-input-wrapper {
  display: flex;
  gap: 8px;
  align-items: center;
}

.bg-color-input {
  flex: 1;
}

.bg-color-picker {
  width: 40px;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  padding: 2px;
  background: var(--bg-input);
  flex-shrink: 0;
}

.bg-color-picker::-webkit-color-swatch-wrapper {
  padding: 2px;
}

.bg-color-picker::-webkit-color-swatch {
  border: none;
  border-radius: 4px;
}

.bg-color-presets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding: 0 4px;
}

.bg-color-swatch {
  width: 32px;
  height: 32px;
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;

  &:hover {
    transform: scale(1.15);
    border-color: var(--primary);
  }

  &.active {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.3);
  }

  &:first-child {
    position: relative;
    overflow: hidden;
  }

  &:first-child::after {
    content: 'A';
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    color: var(--text-light);
    background: var(--bg-input);
  }

  &:nth-child(2) {
    background-image: linear-gradient(45deg, #999 25%, transparent 25%, transparent 75%, #999 75%),
      linear-gradient(45deg, #999 25%, #fff 25%, #fff 75%, #999 75%);
    background-size: 10px 10px;
    background-position: 0 0, 5px 5px;
  }
}

/* 背景图片设置 - 模式选择器 */
.bg-theme-tabs {
  display: flex;
  gap: 4px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 3px;
}

.bg-theme-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-light);
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;

  &:hover {
    color: var(--text);
  }

  &.active {
    background: var(--bg-card);
    color: var(--text);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }
}

.bg-mode-selector {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.bg-mode-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-light);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 11px;
  line-height: 1.2;

  &:hover {
    border-color: var(--primary);
    color: var(--text);
  }

  &.active {
    border-color: var(--primary);
    background: rgba(59, 130, 246, 0.1);
    color: var(--primary);
  }
}

.bg-mode-content {
  margin-top: 4px;
}

/* 内置背景网格 */
.builtin-bg-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  padding: 0 4px;
}

.builtin-bg-item {
  border: 2px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;

  img {
    width: 100%;
    height: 100px;
    object-fit: cover;
    display: block;
  }

  .builtin-bg-name {
    display: block;
    text-align: center;
    padding: 4px 8px;
    font-size: 12px;
    color: var(--text-light);
    background: var(--bg-card);
  }

  &:hover {
    border-color: var(--primary);
    transform: scale(1.02);
  }

  &.active {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.3);

    .builtin-bg-name {
      color: var(--primary);
      font-weight: 600;
    }
  }
}

/* 上传区域 */
.upload-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 16px;
  border: 2px dashed var(--border);
  border-radius: 12px;
  background: var(--bg-input);
  cursor: pointer;
  transition: all 0.2s;
  color: var(--text-light);
  font-size: 14px;
  min-height: 120px;

  &:hover {
    border-color: var(--primary);
    color: var(--text);
    background: rgba(59, 130, 246, 0.03);
  }

  .upload-preview {
    max-width: 100%;
    max-height: 120px;
    border-radius: 8px;
    object-fit: contain;
  }

  .upload-action-text {
    font-size: 13px;
    color: var(--primary);
    font-weight: 500;
  }

  .upload-hint {
    font-size: 12px;
    color: var(--text-light);
    opacity: 0.7;
  }
}

.file-input-hidden {
  display: none;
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

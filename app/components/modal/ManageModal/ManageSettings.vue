<script setup lang="ts">
import IconifyPicker from '~/components/common/IconifyPicker.vue'
import type { SiteSettings } from '~/types/database'
import Layout from './ManageContentLayout.vue'
// 内置背景图片列表（由 scripts/generate-bg-images.mjs 自动生成）
import builtinImages from '~/data/bg-images.json'
import { useIconSourceSettings } from '~/composables/useIconSourceSettings'
import { useLatencySettings } from '~/composables/useLatencySettings'

const { showToast } = useToast()
const appStore = useAppStore()
const { settings: siteSettings, updateSiteSettings, resetSiteSettings } = useSiteSettings()
const { theme } = useTheme()
// 图标获取来源偏好（仅存浏览器本地）
const { preferBrowser, togglePreferBrowser } = useIconSourceSettings()
const { checkCrossOriginAllowed } = useBrowserIconFetcher()
// 延迟检测总开关（仅存浏览器本地）
const { enabled: latencyEnabled, toggleEnabled: toggleLatency } = useLatencySettings()

function handleToggleLatency() {
  toggleLatency()
  showToast(latencyEnabled.value ? '已开启延迟检测' : '已关闭延迟检测')
}

// 开启浏览器端优先前，检测浏览器侧是否已放开跨域
const isCheckingCors = ref(false)

async function handleToggleIconSource() {
  if (isCheckingCors.value) return

  if (preferBrowser.value) {
    togglePreferBrowser(false)
    showToast('已切换为服务端优先')
    return
  }

  isCheckingCors.value = true
  try {
    const allowed = await checkCrossOriginAllowed()
    if (!allowed) {
      showToast('未检测到跨域权限，请先安装并启用允许跨域的浏览器插件，再开启该功能', true)
      return
    }
    togglePreferBrowser(true)
    showToast('已开启，跨域检测通过')
  } finally {
    isCheckingCors.value = false
  }
}

// 保存打开时的原始主题，关闭时还原
const savedTheme = ref(theme.value)

// 背景颜色预设（半透明叠加色）
const bgColorPresets = [
  { value: '', name: '根据主题自动叠加色' },
  { value: 'transparent', name: '透明' },
  { value: 'rgba(15, 23, 42, 0.6)', name: '深色' },
  { value: 'rgba(30, 41, 59, 0.5)', name: '藏青' },
  { value: 'rgba(0, 0, 0, 0.4)', name: '纯黑' },
  { value: 'rgba(255, 255, 255, 0.2)', name: '浅色' },
  { value: 'rgba(59, 130, 246, 0.15)', name: '蓝色' },
  { value: 'rgba(139, 92, 246, 0.15)', name: '紫色' }
]

// ============ 背景图片设置 ============
// 系统设置表单
const settingsForm = ref({
  site_name: '云笈',
  site_icon: '',
  bg_image: '',
  bg_color: '',
  bg_image_dark: '',
  bg_color_dark: ''
})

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
const bgModes = [
  { value: 'none' as const, label: '无背景', icon: 'mdi:close-circle-outline' },
  { value: 'builtin' as const, label: '内置', icon: 'mdi:image-multiple-outline' },
  { value: 'url' as const, label: 'URL地址', icon: 'mdi:link-variant' },
  { value: 'upload' as const, label: '上传', icon: 'mdi:cloud-upload-outline' }
]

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
  // if (!settingsForm.value.site_name.trim()) {
  //   showToast('站点名称不能为空', true)
  //   return
  // }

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
    showToast('空间设置已保存')
    // 同步切换空间列表里「我的空间」的显示名称
    if (appStore.sessionUser) {
      appStore.sessionUser.site_name = settingsForm.value.site_name.trim()
    }
    // savedBgImage.value = settingsForm.value.bg_image
    savedSnapshot.value = { ...settingsForm.value }
  } catch (err: any) {
    showToast(err.data?.message || err.message || '保存失败', true)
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
    showToast('仅支持上传 JPG、PNG、GIF、WebP 格式的图片', true)
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    showToast('图片大小不能超过 5MB', true)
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
    showToast('图片上传成功')
  } catch (err: any) {
    showToast(err.data?.message || err.message || '上传失败', true)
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
          以下配置仅作用于当前空间，切换公开空间时会跟随变化；未设置的项目沿用全局默认。
        </p>
        <div :style="{ display: 'flex', gap: '8px' }">
          <div class="form-group">
            <label>
              <Icon icon="mdi:web" :width="16" :height="16" />
              <span>空间名称</span>
            </label>
            <input v-model="settingsForm.site_name" type="text" placeholder="云笈" class="settings-input" />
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
            <span>页面背景</span>
          </label>

          <!-- 亮/暗主题切换 -->
          <div class="bg-theme-tabs">
            <button class="bg-theme-tab" :class="{ active: bgThemeTab === 'light' }" @click="bgThemeTab = 'light'"
              type="button">
              <Icon icon="mdi:white-balance-sunny" :width="14" :height="14" />
              <span>亮色</span>
            </button>
            <button class="bg-theme-tab" :class="{ active: bgThemeTab === 'dark' }" @click="bgThemeTab = 'dark'"
              type="button">
              <Icon icon="mdi:moon-waning-crescent" :width="14" :height="14" />
              <span>暗色</span>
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
                <span class="builtin-bg-name">{{ img.name }}</span>
              </div>
            </div>
          </div>

          <!-- URL地址 -->
          <div v-if="currentBgMode === 'url'" class="bg-mode-content">
            <input v-model="currentBgImage" type="text" placeholder="输入图片 URL，如 https://example.com/image.jpg"
              class="settings-input" />
          </div>

          <!-- 上传图片 -->
          <div v-if="currentBgMode === 'upload'" class="bg-mode-content">
            <div class="upload-area" @click="fileInputRef?.click()">
              <input ref="fileInputRef" type="file" accept="image/jpeg,image/png,image/gif,image/webp"
                class="file-input-hidden" @change="handleFileUpload" />
              <template v-if="isUploading">
                <Icon icon="mdi:loading" :width="28" :height="28" class="rotating" />
                <span>上传中...</span>
              </template>
              <template v-else-if="currentBgImage && currentBgMode === 'upload'">
                <img :src="currentBgImage" class="upload-preview" />
                <span class="upload-action-text">点击更换图片</span>
              </template>
              <template v-else>
                <Icon icon="mdi:cloud-upload-outline" :width="32" :height="32" />
                <span>点击上传背景图片</span>
                <span class="upload-hint">支持 JPG、PNG、GIF、WebP，最大 5MB</span>
              </template>
            </div>
          </div>
        </div>

        <div v-if="currentBgMode !== 'none'" class="form-group">
          <label>
            <Icon icon="mdi:palette-outline" :width="16" :height="16" />
            <span>{{ bgThemeTab === 'dark' ? '暗色叠加色' : '亮色叠加色' }}</span>
          </label>
          <div class="bg-color-row">
            <div class="bg-color-input-wrapper">
              <input v-model="currentBgColor" type="text" placeholder="如 #1e293b、rgba(0,0,0,0.5)"
                class="settings-input bg-color-input" />
            </div>
            <div class="bg-color-presets">
              <button v-for="c in bgColorPresets" :key="c.value" class="bg-color-swatch"
                :class="{ active: currentBgColor === c.value }" :style="{ backgroundColor: c.value }" :title="c.name"
                @click="currentBgColor = c.value" />
            </div>
          </div>
          <p class="form-hint-text">设置背景叠加颜色，当有背景图片时显示为半透明叠加层</p>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:link-variant" :width="16" :height="16" />
            <span>图标获取方式</span>
          </label>
          <div class="pref-row">
            <div class="pref-text">
              <span class="pref-name">
                优先使用浏览器端获取站点图标
                <em class="pref-badge">{{ preferBrowser ? '浏览器端优先' : '服务端优先' }}</em>
              </span>
              <p class="form-hint-text">
                开启后由本机浏览器直接访问站点获取图标，可解决服务端无法访问内网地址、自签证书站点或被 Cloudflare 拦截站点的问题。
              </p>
              <p class="form-hint-text">
                前置条件：浏览器已允许跨域访问（通常需安装允许跨域的插件），开启时会先检测，未通过则无法开启；抓取失败会自动回退到服务端。该开关仅保存在本机，不随空间同步。
              </p>
            </div>
            <button
              type="button"
              class="switch"
              :class="{ active: preferBrowser }"
              role="switch"
              :aria-checked="preferBrowser"
              :disabled="isCheckingCors"
              :title="isCheckingCors ? '正在检测跨域权限...' : preferBrowser ? '点击改为服务端优先' : '点击改为浏览器端优先'"
              @click="handleToggleIconSource"
            >
              <span class="switch-thumb" />
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:speedometer" :width="16" :height="16" />
            <span>延迟检测</span>
          </label>
          <div class="pref-row">
            <div class="pref-text">
              <span class="pref-name">
                自动检测站点延迟
                <em class="pref-badge">{{ latencyEnabled ? '已开启' : '已关闭' }}</em>
              </span>
              <p class="form-hint-text">
                开启后，站点卡片进入可视区域时自动测速并显示延迟；关闭后不再发起任何检测请求，也不显示延迟。
              </p>
              <p class="form-hint-text">该开关仅保存在本机，不随空间同步。</p>
            </div>
            <button
              type="button"
              class="switch"
              :class="{ active: latencyEnabled }"
              role="switch"
              :aria-checked="latencyEnabled"
              :title="latencyEnabled ? '点击关闭延迟检测' : '点击开启延迟检测'"
              @click="handleToggleLatency"
            >
              <span class="switch-thumb" />
            </button>
          </div>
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
          <span>重置</span>
        </button>
        <button class="btn btn-primary" @click="handleSaveSettings" :disabled="isSavingSettings">
          <Icon v-if="isSavingSettings" icon="mdi:loading" :width="18" :height="18" class="rotating" />
          <Icon v-else icon="mdi:check" :width="18" :height="18" />
          <span>{{ isSavingSettings ? '保存中...' : '保存设置' }}</span>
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

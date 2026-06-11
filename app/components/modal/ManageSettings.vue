<script setup lang="ts">
import IconifyPicker from '~/components/common/IconifyPicker.vue'

const appStore = useAppStore()
const { showToast } = useToast()

// 背景颜色预设（半透明叠加色）
const bgColorPresets = [
  { value: '', name: '无' },
  { value: 'rgba(15, 23, 42, 0.6)', name: '深色' },
  { value: 'rgba(30, 41, 59, 0.5)', name: '藏青' },
  { value: 'rgba(0, 0, 0, 0.4)', name: '纯黑' },
  { value: 'rgba(255, 255, 255, 0.2)', name: '浅色' },
  { value: 'rgba(59, 130, 246, 0.15)', name: '蓝色' },
  { value: 'rgba(139, 92, 246, 0.15)', name: '紫色' }
]

// 系统设置表单
const settingsForm = ref({
  site_name: '云笈',
  site_icon: '',
  bg_image: '',
  bg_color: ''
})
const isSavingSettings = ref(false)

// 监听 appStore.siteSettings 变化，同步到本地表单
watch(() => appStore.siteSettings, (newVal) => {
  settingsForm.value = { ...newVal }
}, { immediate: true, deep: true })

// 保存系统设置
async function handleSaveSettings() {
  if (!settingsForm.value.site_name.trim()) {
    showToast('站点名称不能为空', true)
    return
  }

  isSavingSettings.value = true
  try {
    await appStore.updateSettings({
      site_name: settingsForm.value.site_name.trim(),
      site_icon: settingsForm.value.site_icon,
      bg_image: settingsForm.value.bg_image,
      bg_color: settingsForm.value.bg_color
    })
    showToast('系统设置已保存')
  } catch (err: any) {
    showToast(err.data?.message || err.message || '保存失败', true)
  } finally {
    isSavingSettings.value = false
  }
}
</script>

<template>
  <div class="settings-section">
    <div class="settings-card">
      <div class="settings-form">
        <div class="form-group">
          <label>
            <Icon icon="mdi:web" :width="16" :height="16" />
            <span>站点名称</span>
          </label>
          <input
            v-model="settingsForm.site_name"
            type="text"
            placeholder="输入站点名称"
            class="settings-input"
          />
          <p class="form-hint-text">设置站点名称，将显示在浏览器标签页和页面标题中</p>
        </div>

        <div class="form-group">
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
            <button
              v-if="settingsForm.site_icon"
              class="btn-icon-sm"
              @click="settingsForm.site_icon = ''"
              title="恢复默认图标"
            >
              <Icon icon="mdi:restore" :width="16" :height="16" />
            </button>
          </div>
          <p class="form-hint-text">选择一个 Iconify 图标作为站点图标，留空则使用默认 Logo</p>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:wallpaper" :width="16" :height="16" />
            <span>背景图片 URL</span>
          </label>
          <input
            v-model="settingsForm.bg_image"
            type="text"
            placeholder="输入图片 URL，留空则使用默认背景"
            class="settings-input"
          />
          <p class="form-hint-text">设置页面背景图片，支持任何图片格式的 URL 地址</p>
        </div>

        <div class="form-group">
          <label>
            <Icon icon="mdi:palette-outline" :width="16" :height="16" />
            <span>背景颜色 / 叠加色</span>
          </label>
          <div class="bg-color-row">
            <div class="bg-color-input-wrapper">
              <input
                v-model="settingsForm.bg_color"
                type="text"
                placeholder="如 #1e293b、rgba(0,0,0,0.5)"
                class="settings-input bg-color-input"
              />
              <input
                type="color"
                :value="settingsForm.bg_color.startsWith('#') ? settingsForm.bg_color : '#000000'"
                @input="settingsForm.bg_color = ($event.target as HTMLInputElement).value"
                class="bg-color-picker"
              />
            </div>
            <div class="bg-color-presets">
              <button
                v-for="c in bgColorPresets"
                :key="c.value"
                class="bg-color-swatch"
                :class="{ active: settingsForm.bg_color === c.value }"
                :style="{ background: c.value }"
                :title="c.name"
                @click="settingsForm.bg_color = c.value"
              />
            </div>
          </div>
          <p class="form-hint-text">设置背景叠加颜色，当有背景图片时显示为半透明叠加层</p>
        </div>

        <div class="settings-preview">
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
            <span class="preview-name">{{ settingsForm.site_name || '站点名称' }}</span>
          </div>
        </div>
      </div>

      <button
        class="btn btn-primary save-settings-btn"
        @click="handleSaveSettings"
        :disabled="isSavingSettings"
      >
        <Icon v-if="isSavingSettings" icon="mdi:loading" :width="18" :height="18" class="rotating" />
        <Icon v-else icon="mdi:check" :width="18" :height="18" />
        <span>{{ isSavingSettings ? '保存中...' : '保存设置' }}</span>
      </button>
    </div>
  </div>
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
    content: '✕';
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    color: var(--text-light);
    background: var(--bg-input);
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

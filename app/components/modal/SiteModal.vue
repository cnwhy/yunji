<script setup lang="ts">
import type { Site, Category, Environment } from '~/types/database'
import { DataService } from '~/services/dataService'
import { getAllUrlSuggestions } from '~/composables/useUrlAutoFill'
import { useIconAnalyzer } from '~/composables/useIconAnalyzer'
import Dialog from '~/components/common/Dialog.vue'
import EnvUrlRow from '~/components/common/EnvUrlRow.vue'
import IconifyPicker from '~/components/common/IconifyPicker.vue'

const props = defineProps<{
  modelValue: boolean
  siteId?: string | null
  preCategoryId?: string | null
  categories: Category[]
  environments: Environment[]
  cloneData?: {
    name: string
    categoryId: string | null
    icon: string | null
    remark: string | null
    urls: Array<{ environment_id: string; url: string }>
  } | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const appStore = useAppStore()
const { showToast } = useToast()
const { analyzeIcon, convertIconToDataUrl, isIconifyIcon } = useIconAnalyzer()

// 加载状态
const isAnalyzingIcon = ref(false)
const isConvertingIcon = ref(false)

// 表单数据
const form = ref({
  name: '',
  categoryId: '',
  icon: '',
  remark: '',
  urls: {} as Record<string, string>
})

// 新建分类
const CATEGORY_CREATE_VALUE = '__create_category__'
const showAddCategory = ref(false)
const newCategoryName = ref('')
const isCreatingCategory = ref(false)
const newCategoryInput = ref<HTMLInputElement | null>(null)

// 下拉框选择“创建新分类”时切换为输入模式
const categoryModel = computed({
  get: () => form.value.categoryId,
  set: (value: string) => {
    if (value === CATEGORY_CREATE_VALUE) {
      startAddCategory()
      return
    }
    form.value.categoryId = value
  }
})

// 图标预览
const iconPreview = computed(() => {
  // return form.value.icon || getFavicon(form.value.urls[appStore.currentEnvId || ''] || '')
  return form.value.icon
})

// 解析预览图标（用于区分 Iconify、SVG 和普通图片）
const previewIconType = computed(() => {
  const icon = form.value.icon
  
  if (!icon) {
    return 'default'
  }
  
  // 检查是否是 SVG data URL
  if (icon.startsWith('data:image/svg+xml')) {
    return 'svg'
  }
  
  if (icon.startsWith('data:') || icon.startsWith('http')) {
    return 'image'
  }
  
  const parts = icon.split(':')
  if (parts.length >= 2) {
    const commonPrefixes = ['mdi', 'fa', 'bi', 'ri', 'tabler', 'heroicons', 'carbon', 'ph', 'lucide', 'emojione', 'twemoji', 'noto']
    const prefix = parts[0]?.toLowerCase() || ''
    
    // 只要有 prefix:name 格式，且不是 URL，就认为是 Iconify
    if (parts.length === 3 || commonPrefixes.includes(prefix) || !icon.includes('/')) {
      return 'iconify'
    }
  }
  
  return 'image'
})

const previewIconName = computed(() => {
  if (previewIconType.value === 'iconify') {
    return form.value.icon.split(':').slice(0, 2).join(':')
  }
  return ''
})

const previewIconColor = computed(() => {
  if (previewIconType.value === 'iconify') {
    const parts = form.value.icon.split(':')
    return parts[2] || ''
  }
  return ''
})

// 提取 SVG 内容（如果是 SVG data URL）
const previewSvgContent = computed(() => {
  if (previewIconType.value !== 'svg') {
    return ''
  }
  
  const icon = form.value.icon
  let svgContent = ''
  
  if (icon.includes('base64,')) {
    // base64 编码的 SVG
    const parts = icon.split('base64,')
    if (parts.length > 1 && parts[1]) {
      try {
        svgContent = atob(parts[1])
      } catch (e) {
        console.warn('[SiteModal] Base64 SVG 解码失败:', e)
      }
    }
  } else {
    // URL 编码的 SVG
    const prefixEnd = icon.indexOf(',')
    if (prefixEnd !== -1) {
      svgContent = decodeURIComponent(icon.substring(prefixEnd + 1))
    }
  }
  
  return svgContent
})

// 默认图标
const defaultIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E"

// 模态框标题
const modalTitle = computed(() => {
  return props.siteId ? '编辑网站' : '添加网站'
})

// 监听模态框打开，初始化表单
watch(() => props.modelValue, async (isOpen) => {
  if (isOpen) {
    await initForm()
  }
})

// 初始化表单
async function initForm() {
  // 重置表单
  form.value = {
    name: '',
    categoryId: props.preCategoryId || '',
    icon: '',
    remark: '',
    urls: {}
  }
  showAddCategory.value = false
  newCategoryName.value = ''

  // 初始化环境 URL
  props.environments.forEach(env => {
    form.value.urls[env.id] = ''
  })

  // 如果是编辑模式，填充数据
  if (props.siteId) {
    const site = appStore.sites.find(s => s.id === props.siteId)
    if (site) {
      form.value.name = site.name
      form.value.categoryId = site.category_id || ''
      form.value.icon = site.icon || ''
      form.value.remark = site.remark || ''
      
      site.site_urls?.forEach(u => {
        form.value.urls[u.environment_id] = u.url
      })
    }
  } else if (props.cloneData) {
    // 如果是克隆模式，填充克隆数据
    form.value.name = props.cloneData.name
    form.value.categoryId = props.cloneData.categoryId || ''
    form.value.icon = props.cloneData.icon || ''
    form.value.remark = props.cloneData.remark || ''
    
    props.cloneData.urls?.forEach(u => {
      form.value.urls[u.environment_id] = u.url
    })
  }
}

async function startAddCategory() {
  showAddCategory.value = true
  newCategoryName.value = ''
  await nextTick()
  newCategoryInput.value?.focus()
}

function finishAddCategory(id: string) {
  form.value.categoryId = id
  showAddCategory.value = false
  newCategoryName.value = ''
}

function cancelAddCategory() {
  showAddCategory.value = false
  newCategoryName.value = ''
}

// 创建分类并选中
async function handleCreateCategory() {
  const name = newCategoryName.value.trim()
  if (!name) {
    showToast('请输入分类名称', true)
    return
  }
  if (isCreatingCategory.value) return

  // 同名分类直接选中，避免重复创建
  const existing = props.categories.find(cat => cat.name.trim() === name)
  if (existing) {
    finishAddCategory(existing.id)
    showToast(`已选择「${existing.name}」`)
    return
  }

  isCreatingCategory.value = true
  try {
    const dataService = new DataService()
    const maxSortOrder = props.categories.length > 0
      ? Math.max(...props.categories.map(cat => cat.sort_order))
      : 0
    const id = await dataService.createItem('category', name, maxSortOrder + 100)

    await appStore.refreshData()
    finishAddCategory(id)

    showToast(`已添加分类「${name}」`)
  } catch (err: any) {
    showToast(err.message || '添加分类失败', true)
  } finally {
    isCreatingCategory.value = false
  }
}

// 保存网站
async function handleSave() {
  if (!form.value.name.trim()) {
    showToast('请输入网站名称', true)
    return
  }

  try {
    const dataService = new DataService()
    
    // 构建 URL 数组
    const urls = Object.entries(form.value.urls)
      .filter(([_, url]) => url.trim())
      .map(([envId, url]) => ({
        environment_id: envId,
        url: url.trim()
      }))

    await dataService.saveSite(
      props.siteId || null,
      {
        name: form.value.name.trim(),
        categoryId: form.value.categoryId || null,
        icon: form.value.icon.trim() || null,
        remark: form.value.remark.trim() || null
      },
      urls
    )

    // 刷新数据
    await appStore.refreshData()
    
    showToast(props.siteId ? '已更新' : '已添加')
    emit('saved')
    handleClose()
  } catch (err: any) {
    showToast(err.message || '保存失败', true)
  }
}

// 关闭模态框
function handleClose() {
  emit('update:modelValue', false)
}

// ESC 键关闭由 Reka UI Dialog 组件内部处理（仅关闭最顶层对话框）

// 自动获取图标
async function handleAutoFetchIcon() {
  // 收集所有有值的 URL
  const urls = Object.entries(form.value.urls)
    .filter(([_, url]) => url && url.trim())
    .map(([envId, url]) => ({ envId, url: url.trim() }))
  
  if (urls.length === 0) {
    showToast('请先填写至少一个环境链接', true)
    return
  }
  
  isAnalyzingIcon.value = true
  
  try {
    // 如果只有一个 URL，直接请求
    if (urls.length === 1) {
      const firstUrl = urls[0]
      if (!firstUrl) return
      
      const iconUrl = await analyzeIcon(firstUrl.url)
      
      if (iconUrl) {
        form.value.icon = iconUrl
        showToast(`图标已获取`)
      } else {
        showToast('未能找到图标，请手动输入', true)
      }
      return
    }
    
    // 多个 URL：并发请求，取最快成功的那个
    console.log(`[Icon Fetch] 开始并发获取 ${urls.length} 个 URL 的图标...`)
    
    // 创建竞态 Promise
    const racePromises = urls.map(({ envId, url }) => {
      return new Promise<{ icon: string | null; envId: string; url: string }>((resolve, reject) => {
        analyzeIcon(url)
          .then(icon => {
            if (icon) {
              console.log(`[Icon Fetch] ✅ ${envId} 成功: ${icon}`)
              resolve({ icon, envId, url })
            } else {
              console.warn(`[Icon Fetch] ⚠️ ${envId} 未找到图标`)
              reject(new Error(`${envId} 未找到图标`))
            }
          })
          .catch(error => {
            console.warn(`[Icon Fetch] ❌ ${envId} 失败:`, error.message)
            reject(error)
          })
      })
    })
    
    // 使用 Promise.any 获取第一个成功的结果
    try {
      const winner = await Promise.any(racePromises)
      if (winner.icon) {
        form.value.icon = winner.icon
        showToast(`图标已获取`)
        console.log(`[Icon Fetch] 🏆 获胜者: ${winner.envId}`)
      } else {
        showToast('未能找到图标，请手动输入', true)
      }
    } catch (error) {
      // 所有请求都失败了
      console.warn('[Icon Fetch] 所有 URL 都未能获取图标')
      showToast('未能找到图标，请手动输入', true)
    }
  } catch (error: any) {
    showToast(error.message || '获取图标失败', true)
  } finally {
    isAnalyzingIcon.value = false
  }
}

// 为单个环境获取图标
const fetchingEnvIcons = ref<Record<string, boolean>>({})

async function handleFetchEnvIcon(envId: string) {
  const url = form.value.urls[envId]
  
  if (!url || !url.trim()) {
    showToast('请先填写该环境的链接', true)
    return
  }
  
  fetchingEnvIcons.value[envId] = true
  
  try {
    const iconUrl = await analyzeIcon(url.trim())
    
    if (iconUrl) {
      form.value.icon = iconUrl
      showToast('图标已获取')
    } else {
      showToast('未能找到图标', true)
    }
  } catch (error: any) {
    showToast(error.message || '获取图标失败', true)
  } finally {
    fetchingEnvIcons.value[envId] = false
  }
}

// 将当前图标转换为 Data URL
async function handleConvertToDataUrl() {
  const currentIcon = form.value.icon
  
  if (!currentIcon || !currentIcon.trim()) {
    showToast('请先获取或输入图标 URL', true)
    return
  }
  
  // 如果已经是 data URL，提示用户
  if (currentIcon.startsWith('data:')) {
    showToast('图标已经是 Data URL 格式', true)
    return
  }
  
  isConvertingIcon.value = true
  
  try {
    showToast('正在转换...')
    const dataUrl = await convertIconToDataUrl(currentIcon.trim())
    
    if (dataUrl) {
      form.value.icon = dataUrl
      showToast('转换成功')
    } else {
      showToast('转换失败', true)
    }
  } catch (error: any) {
    showToast(error.message || '转换失败', true)
  } finally {
    isConvertingIcon.value = false
  }
}
</script>

<template>
  <Dialog 
    :model-value="modelValue" 
    @update:model-value="emit('update:modelValue', $event)"
    :title="modalTitle"
    :max-width="'480px'"
  >
    <form @submit.prevent="handleSave">
          <!-- 网站名称和分类（一行） -->
          <div class="form-row-inline">
            <div class="form-field" style="flex: 2;">
              <label for="siteName">网站名称 *</label>
              <input 
                id="siteName"
                v-model="form.name" 
                type="text" 
                placeholder="输入网站名称"
                required
                autofocus
              >
            </div>
            <div class="form-field" style="flex: 1;">
              <label for="siteCategory">分类</label>
              <select 
                v-if="!showAddCategory"
                id="siteCategory"
                v-model="categoryModel"
              >
                <option value="">选择分类</option>
                <option 
                  v-for="cat in categories" 
                  :key="cat.id" 
                  :value="cat.id"
                >
                  {{ cat.name }}
                </option>
                <option :value="CATEGORY_CREATE_VALUE" class="category-create-option">＋ 创建新分类</option>
              </select>
              <div v-else class="category-create-row">
                <input
                  ref="newCategoryInput"
                  v-model="newCategoryName"
                  type="text"
                  placeholder="新分类名称"
                  @keydown.enter.prevent="handleCreateCategory"
                  @keydown.esc.stop.prevent="cancelAddCategory"
                >
                <button
                  type="button"
                  class="category-action-btn confirm"
                  title="确定"
                  :disabled="isCreatingCategory"
                  @click="handleCreateCategory"
                >
                  <Icon
                    :icon="isCreatingCategory ? 'mdi:loading' : 'mdi:check'"
                    :width="16"
                    :height="16"
                    :class="{ 'animate-spin': isCreatingCategory }"
                  />
                </button>
                <button
                  type="button"
                  class="category-action-btn"
                  title="取消"
                  @click="cancelAddCategory"
                >
                  <Icon icon="mdi:close" :width="16" :height="16" />
                </button>
              </div>
            </div>
          </div>

          <!-- 备注 -->
          <div class="form-row">
            <label for="siteRemark">备注</label>
            <input 
              id="siteRemark"
              v-model="form.remark" 
              type="text" 
              placeholder="输入备注信息（可选）"
            >
          </div>

          <!-- 环境 URL -->
          <div class="form-row">
            <label>
              环境链接
              <!-- <span v-if="!props.siteId" style="font-size: 0.85em; color: var(--text-light); font-weight: normal; margin-left: 8px;">
                （填写一个后，切换到其他环境查看建议）
              </span>
              <span v-else style="font-size: 0.85em; color: var(--text-light); font-weight: normal; margin-left: 8px;">
                （点击空输入框可查看建议）
              </span> -->
            </label>
            <div class="env-url-list">
              <EnvUrlRow
                v-for="env in environments" 
                :key="env.id"
                :env="env"
                :model-value="form.urls[env.id] || ''"
                :is-fetching="!!fetchingEnvIcons[env.id] || false"
                :all-urls="form.urls"
                :environments="environments"
                :sites="appStore.sites"
                @update:model-value="(val) => form.urls[env.id] = val"
                @fetch-icon="handleFetchEnvIcon"
              />
            </div>
          </div>

          <!-- 站点图标 -->
          <div class="form-row">
            <label for="siteIcon">站点图标</label>
            <div style="display: flex; gap: 8px; align-items: center;">
              <input 
                id="siteIcon"
                v-model="form.icon" 
                type="text" 
                placeholder="留空则自动获取，或使用 Iconify 图标"
                style="flex: 1;"
              >
              
              <!-- 图标预览 -->
              <IconifyPicker v-model="form.icon">
                <template #trigger="{ openModal }">
                  <div class="icon-preview-wrapper" @click="openModal" style="cursor: pointer;" title="点击选择 Iconify 图标">
                    <!-- Iconify 图标预览 -->
                    <div 
                      v-if="previewIconType === 'iconify'"
                      class="icon-preview iconify-preview"
                    >
                      <Icon 
                        :icon="previewIconName"
                        :error-icon="true"
                        width="100%" 
                        height="100%" 
                        :style="{ color: previewIconColor || undefined }"
                      />
                    </div>
                    
                    <!-- SVG Data URL 预览 - 直接嵌入 SVG -->
                    <div 
                      v-else-if="previewIconType === 'svg'"
                      class="icon-preview svg-preview"
                      v-html="previewSvgContent"
                    />
                    
                    <!-- 普通图片预览 -->
                    <img 
                      v-else
                      :src="iconPreview || defaultIcon" 
                      class="icon-preview"
                      alt="图标预览"
                    >
                  </div>
                </template>
              </IconifyPicker>
              
              <button
                type="button"
                class="btn"
                @click="handleAutoFetchIcon"
                :disabled="isAnalyzingIcon"
                title="自动获取图标"
                style="white-space: nowrap; padding: 6px 5px; font-size: 0.9em; min-width: 80px; background: var(--bg-input); color: var(--text); border: 1px solid var(--border); justify-content: center;"
              >
                {{ isAnalyzingIcon ? '分析中...' : '自动获取' }}
              </button>
              <button
                type="button"
                class="btn btn-icon"
                @click="handleConvertToDataUrl"
                :disabled="isConvertingIcon"
                title="将图标转换为 Data URL（支持 Iconify 和普通图片）"
                style="padding: 4px; min-width: 28px; height: 28px;"
              >
                <Icon 
                  :icon="isConvertingIcon ? 'mdi:loading' : 'mdi:swap-horizontal'" 
                  :width="16" 
                  :height="16" 
                  :class="{ 'animate-spin': isConvertingIcon }"
                />
              </button>
            </div>
            <div class="form-hint">
              💡 提示：点击预览图标可选择 Iconify 图标，格式为 图标名:颜色
            </div>
          </div>
      </form>

      <template #footer>
        <div class="modal-actions">
          <button 
            type="button" 
            class="btn" 
            @click="handleClose"
            style="background: var(--bg-input); color: var(--text);"
          >
            取消
          </button>
          <button 
            type="submit" 
            class="btn btn-primary"
            @click="handleSave"
          >
            保存
          </button>
        </div>
      </template>
  </Dialog>
</template>

<style scoped lang="scss">
/* 样式已在 main.scss 中定义 */

.icon-preview-wrapper {
  position: relative;
}

.icon-preview {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--bg-input);
  padding: 4px;
  object-fit: contain;
}

.iconify-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  padding: 4px;
  background: transparent;
}

/* SVG 预览容器 */
.svg-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  padding: 4px;
  background: transparent;
}

/* SVG 内容自适应 */
.svg-preview :deep(svg) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* 分类下拉框内联新建 */
.form-field .category-create-row {
  display: flex;
  gap: 4px;
  align-items: stretch;

  input {
    flex: 1;
    min-width: 0;
    width: auto;
    padding: 8px 10px;
    border: 1px solid var(--primary);
    border-radius: 8px;
    font-size: 0.9rem;
    background: var(--bg-input);
    color: var(--text);

    &:focus {
      outline: none;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
    }
  }
}

.category-create-option {
  color: var(--primary);
  font-weight: 500;
}

.category-action-btn {
  flex: 0 0 30px;
  width: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-light);
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    color: var(--text);
    border-color: var(--text-light);
  }

  &.confirm {
    color: var(--primary);
    border-color: var(--primary);

    &:hover {
      background: rgba(59, 130, 246, 0.1);
    }
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.form-hint {
  font-size: 0.8em;
  color: var(--text-light);
  margin-top: 4px;
}
</style>

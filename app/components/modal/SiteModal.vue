<script setup lang="ts">
import type { Site, Category, Environment } from '~/types/database'
import { getFavicon } from '~/composables/useUtils'
import { DataService } from '~/services/dataService'
import { getAllUrlSuggestions } from '~/composables/useUrlAutoFill'
import { useIconAnalyzer } from '~/composables/useIconAnalyzer'
import { Icon } from '@iconify/vue'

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
const { analyzeIcon, convertIconToDataUrl } = useIconAnalyzer()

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

// 图标预览
const iconPreview = computed(() => {
  // return form.value.icon || getFavicon(form.value.urls[appStore.currentEnvId || ''] || '')
  return form.value.icon
})

// 默认图标
const defaultIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E"

// 模态框标题
const modalTitle = computed(() => {
  return props.siteId ? '编辑网站' : '添加网站'
})

// 建议浮层状态
interface SuggestionItem {
  url: string
}

const suggestionBox = ref<{
  show: boolean
  targetEnvId: string
  suggestions: SuggestionItem[]
  position: { top: number; left: number }
}>({
  show: false,
  targetEnvId: '',
  suggestions: [],
  position: { top: 0, left: 0 }
})

// 检查是否应该显示建议
function checkAndShowSuggestion(envId: string) {
  // 如果当前环境已经有值，不显示建议
  if (form.value.urls[envId]) {
    hideSuggestion()
    return
  }
  
  // 找到所有有值的源环境
  const sourceEnvs: Array<{ envId: string; url: string; envName: string }> = []
  
  for (const [eid, url] of Object.entries(form.value.urls)) {
    if (eid !== envId && url && url.length > 10) {
      const env = props.environments.find(e => e.id === eid)
      sourceEnvs.push({
        envId: eid,
        url,
        envName: env?.name || eid
      })
    }
  }
  
  if (sourceEnvs.length === 0) {
    hideSuggestion()
    return
  }
  
  // 为每个源环境生成建议
  const suggestions: SuggestionItem[] = []
  const seenUrls = new Set<string>()  // 去重
  
  for (const source of sourceEnvs) {
    // 使用新的 API 获取所有可能的 URL
    const allSuggestions = getAllUrlSuggestions(
      source.envId,
      source.url,
      props.environments.map(e => ({ id: e.id, name: e.name })),
      appStore.sites
    )
    console.log('getAllUrlSuggestions: ', allSuggestions)
    
    const urls = allSuggestions[envId]
    if (!urls || urls.length === 0) continue
    
    // 添加所有未重复的 URL
    for (const suggestedUrl of urls) {
      if (!seenUrls.has(suggestedUrl)) {
        suggestions.push({
          url: suggestedUrl
        })
        seenUrls.add(suggestedUrl)
      }
    }
  }
  
  if (suggestions.length === 0) {
    hideSuggestion()
    return
  }
  
  // 获取当前焦点元素的Position
  const activeElement = document.activeElement as HTMLElement
  if (!activeElement || !activeElement.getBoundingClientRect) {
    return
  }
  
  const rect = activeElement.getBoundingClientRect()
  
  suggestionBox.value = {
    show: true,
    targetEnvId: envId,
    suggestions,
    position: {
      top: rect.bottom + window.scrollY + 8,
      left: rect.left + window.scrollX
    }
  }
}

// 监听URL变化，动态显示/隐藏建议
watch(
  () => form.value.urls,
  (newUrls) => {
    // 检查当前聚焦的环境
    const activeElement = document.activeElement as HTMLInputElement
    if (!activeElement || !activeElement.closest('.env-row')) {
      return
    }
    
    // 找到当前聚焦的环境ID
    const envRow = activeElement.closest('.env-row')
    const input = envRow?.querySelector('input')
    if (!input) return
    
    // 通过遍历找到对应的环境ID
    let currentEnvId: string | undefined
    for (const env of props.environments) {
      const envInput = document.querySelector(`.env-row:nth-child(${props.environments.indexOf(env) + 1}) input`)
      if (envInput === input) {
        currentEnvId = env.id
        break
      }
    }
    
    if (!currentEnvId) return
    
    // 如果当前值为空，尝试显示建议
    const newValue = newUrls[currentEnvId] || ''
    if (!newValue) {
      checkAndShowSuggestion(currentEnvId)
    }
  },
  { deep: true }
)

// 显示建议浮层
function showSuggestion(envId: string, event: FocusEvent) {
  checkAndShowSuggestion(envId)
}

// 隐藏建议浮层
function hideSuggestion() {
  suggestionBox.value.show = false
}

// 应用建议
function applySuggestion(url: string) {
  form.value.urls[suggestionBox.value.targetEnvId] = url
  hideSuggestion()
}

// 监听点击浮层外部，关闭浮层
let isClickingSuggestion = false

function handleClickOutside(event: MouseEvent) {
  const target = event.target as HTMLElement
  
  // 如果点击的是建议浮层内部，不关闭
  if (target.closest('.suggestion-box')) {
    isClickingSuggestion = true
    return
  }
  
  // 如果点击的是环境URL输入框，不关闭（因为会重新触发focus）
  if (target.closest('.env-row input')) {
    return
  }
  
  // 其他情况关闭浮层
  if (!isClickingSuggestion) {
    hideSuggestion()
  }
  
  isClickingSuggestion = false
}

// 组件挂载时添加点击监听
onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

// 组件卸载时移除监听
onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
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
  hideSuggestion()
  emit('update:modelValue', false)
}

// 处理 ESC 键
function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.modelValue) {
    handleClose()
  }
}

// 组件挂载时添加全局键盘监听
onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})

// 组件卸载时移除监听
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})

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
        showToast(`图标已获取 (${firstUrl.envId})`)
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
        showToast(`图标已获取 (${winner.envId})`)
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
  <Teleport to="body">
    <div 
      class="modal-overlay" 
      :class="{ open: modelValue }"
    >
      <div class="modal">
        <h2>{{ modalTitle }}</h2>
        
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
                id="siteCategory"
                v-model="form.categoryId"
              >
                <option value="">选择分类</option>
                <option 
                  v-for="cat in categories" 
                  :key="cat.id" 
                  :value="cat.id"
                >
                  {{ cat.name }}
                </option>
              </select>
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
              <div 
                v-for="env in environments" 
                :key="env.id" 
                class="env-row"
                style="gap: 6px;"
              >
                <span 
                  class="env-label" 
                  :style="{ color: env.color || 'var(--text-light)' }"
                >
                  {{ env.name }}
                </span>
                <input 
                  type="url" 
                  :placeholder="`输入 ${env.name} 环境链接`"
                  v-model="form.urls[env.id]"
                  @focus="(e) => showSuggestion(env.id, e)"
                  style="flex: 1;"
                >
                <button
                  type="button"
                  class="btn btn-icon"
                  @click="handleFetchEnvIcon(env.id)"
                  :disabled="fetchingEnvIcons[env.id]"
                  :title="`从 ${env.name} 获取图标`"
                  style="padding: 4px; min-width: 28px; height: 28px;"
                >
                  <Icon 
                    :icon="fetchingEnvIcons[env.id] ? 'mdi:loading' : 'mdi:download'" 
                    :class="{ 'animate-spin': fetchingEnvIcons[env.id] }"
                  />
                </button>
              </div>
            </div>
          </div>

          <!-- 站点图标 -->
          <div class="form-row">
            <label for="siteIcon">站点图标</label>
            <div style="display: flex; gap: 8px; align-items: center;">
              <input 
                id="siteIcon"
                v-model="form.icon" 
                type="url" 
                placeholder="留空则自动获取"
                style="flex: 1;"
              >
              <img 
                :src="iconPreview || defaultIcon" 
                class="icon-preview"
                alt="图标预览"
                style="margin-left: 0;"
              >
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
                title="将图标 URL 转换为 Data URL"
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
          </div>

          <!-- 操作按钮 -->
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
            >
              保存
            </button>
          </div>
        </form>
      </div>
      
      <!-- 建议浮层 -->
      <Teleport to="body">
        <div 
          v-if="suggestionBox.show && suggestionBox.suggestions.length > 0" 
          class="suggestion-box"
          :style="{
            top: `${suggestionBox.position.top}px`,
            left: `${suggestionBox.position.left}px`
          }"
        >
          <div 
            v-for="(item, index) in suggestionBox.suggestions" 
            :key="index"
            class="suggestion-item"
            @click="applySuggestion(item.url)"
          >
            <code class="suggestion-url">{{ item.url }}</code>
          </div>
        </div>
      </Teleport>
    </div>
  </Teleport>
</template>

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

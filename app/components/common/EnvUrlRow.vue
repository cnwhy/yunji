<script setup lang="ts">
import { ref, computed } from 'vue'
import { Icon } from '@iconify/vue'
import { PopoverRoot, PopoverTrigger, PopoverContent, PopoverPortal } from 'reka-ui'
import type { Environment, Site } from '~/types/database'
import { getAllUrlSuggestions } from '~/composables/useUrlAutoFill'

const props = defineProps<{
  env: Environment
  modelValue: string
  isFetching: boolean
  allUrls: Record<string, string>  // 所有环境的 URL
  environments: Environment[]
  sites: Site[]
}>()

const getFocus = ref(false);

const emit = defineEmits<{
  'update:modelValue': [value: string]
  fetchIcon: [envId: string]
}>()

// 建议列表
const suggestions = ref<Array<{ url: string }>>([])
const showSuggestions = ref(false)
const selectedIndex = ref(-1) // 当前选中的建议索引

// 检查是否应该显示建议
function checkAndShowSuggestion() {
  // 如果当前环境已经有值，不显示建议
  //   if (props.modelValue) {
  //     hideSuggestion()
  //     return
  //   }

  // 找到所有有值的源环境
  let sourceEnvs: Array<{ envId: string; url: string; envName: string }> = []

  for (const [eid, url] of Object.entries(props.allUrls)) {
    if (eid !== props.env.id && url && url.length > 10) {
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
  let newSuggestions: Array<{ url: string }> = []
  const seenUrls = new Set<string>()  // 去重

  for (const source of sourceEnvs) {
    const allSuggestions = getAllUrlSuggestions(
      source.envId,
      source.url,
      props.environments.map(e => ({ id: e.id, name: e.name })),
      props.sites
    )

    const urls = allSuggestions[props.env.id]
    if (!urls || urls.length === 0) continue

    // 添加所有未重复的 URL
    for (const suggestedUrl of urls) {
      if (!seenUrls.has(suggestedUrl)) {
        newSuggestions.push({
          url: suggestedUrl
        })
        seenUrls.add(suggestedUrl)
      }
    }
  }
  if (props.modelValue) {
    newSuggestions = newSuggestions.filter((source) => source.url.includes(props.modelValue) && props.modelValue !== source.url)
  }
  if (newSuggestions.length === 0) {
    hideSuggestion()
    return
  }

  suggestions.value = newSuggestions
  showSuggestions.value = true
  selectedIndex.value = -1 // 重置选中索引
}

// 隐藏建议
function hideSuggestion() {
  showSuggestions.value = false
  suggestions.value = []
  selectedIndex.value = -1
}

// 应用建议
function applySuggestion(url: string) {
  emit('update:modelValue', url)
  hideSuggestion()
}

// 键盘导航处理
function handleKeydown(event: KeyboardEvent) {
  if (!showSuggestions.value || suggestions.value.length === 0) return

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      selectedIndex.value = Math.min(selectedIndex.value + 1, suggestions.value.length - 1)
      break
    case 'ArrowUp':
      event.preventDefault()
      selectedIndex.value = Math.max(selectedIndex.value - 1, -1)
      break
    case 'Enter':
      if (selectedIndex.value >= 0 && selectedIndex.value < suggestions.value.length) {
        event.preventDefault()
        const selected = suggestions.value[selectedIndex.value]
        if (selected) {
          applySuggestion(selected.url)
        }
      }
      break
    case 'Escape':
      event.preventDefault()
      hideSuggestion()
      break
  }
}

watch(() => {
  return [getFocus.value, props.modelValue]
}, () => {
  if (getFocus.value) {
    checkAndShowSuggestion()
  } else {
    setTimeout(() => {
      hideSuggestion()
    }, 300)
  }
})

</script>

<template>
  <div class="env-row" style="gap: 6px;">
    <span class="env-label" :style="{ color: env.color || 'var(--text-light)' }">
      {{ env.name }}
    </span>

    <PopoverRoot :open="showSuggestions">
      <PopoverTrigger as-child>
        <input type="url" :placeholder="`输入 ${env.name} 环境链接`" :value="modelValue"
          @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)" @focus="getFocus = true"
          @blur="getFocus = false" @keydown="handleKeydown" style="flex: 1;" autocomplete="off">
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent v-if="suggestions.length > 0" class="suggestion-popover reka-popover-content" :side-offset="4"
          align="center" :collision-padding="8">
          <div v-for="(item, index) in suggestions" :key="index" class="suggestion-item"
            :class="{ 'is-selected': index === selectedIndex }"
            @click="() => applySuggestion(item.url)"
            @mouseenter="selectedIndex = index">
            <code class="suggestion-url">{{ item.url }}</code>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <button type="button" class="btn btn-icon" @click="$emit('fetchIcon', env.id)" :disabled="isFetching"
      :title="`从 ${env.name} 获取图标`" style="padding: 4px; min-width: 28px; height: 28px;">
      <Icon :icon="isFetching ? 'mdi:loading' : 'mdi:download'" :class="{ 'animate-spin': isFetching }" />
    </button>
  </div>
</template>

<style scoped>
/* 样式继承自父组件 */
</style>

<style>
/* Reka UI Popover 需要全局样式，因为使用 Portal 渲染到 body */
.suggestion-popover.reka-popover-content {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  padding: 4px;
  z-index: 9999;
  width: 400px;
  max-height: 300px;
  overflow-y: auto;
  animation: popoverShow 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.suggestion-popover.reka-popover-content:focus {
  outline: none;
}

@keyframes popoverShow {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.95);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.suggestion-popover .suggestion-item {
  padding: 8px 12px;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.suggestion-popover .suggestion-item:hover,
.suggestion-popover .suggestion-item.is-selected {
  background-color: color-mix(in srgb, var(--primary) 20%, transparent);
}

.suggestion-popover .suggestion-url {
  font-size: 0.85em;
  color: var(--text);
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

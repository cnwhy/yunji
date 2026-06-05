<script setup lang="ts">
import { Icon, iconLoaded, loadIcons } from '@iconify/vue'

const props = withDefaults(defineProps<{
  icon: string
  size?: number | string
  color?: string
  style?: unknown
  errorIcon?: string | boolean
}>(), { errorIcon: false })

const noIcon = ref(false)
const style = computed(() => {
  const style = {
    color: props.color,
    ...(props.style || {})
  }
  if (noIcon.value) style.color = '#c3c4c7';
  return style
})


const errorIcon = computed(() => {
  if (props.errorIcon === true) return 'icon-park-outline:error-picture'
  return props.errorIcon || false
})

// 检测图标是否存在
const checkIconExists = async (icon: string) => {
  if (iconLoaded(icon)) return true;
  return new Promise<boolean>((resolve, reject) => {
    loadIcons([icon], (loaded, missing) => {
      if (loaded.length > 0) {
        return resolve(true)
      }
      if (missing.length > 0) {
        return resolve(false)
      }
    });
  })
}

watch(() => props.icon, async (newIcon) => {
  noIcon.value = false
  const iconExists = await checkIconExists(newIcon)
  if (!iconExists) noIcon.value = true
}, { immediate: true })

</script>

<template>
  <Icon :icon="noIcon && errorIcon ? errorIcon : props.icon" :width="size || '1em'" :height="size || '1em'"
    :style="style" />
</template>

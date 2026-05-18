<script setup lang="ts">
import { Icon } from '@iconify/vue'

const props = defineProps<{
  icon: string
  size?: number | string
  color?: string
  style?: unknown
}>()

const style = computed(() => {
  return {
    color: props.color,
    ...(props.style || {})
  }
})

</script>

<template>
  <Icon 
    :icon="icon" 
    :width="size || '1em'" 
    :height="size || '1em'"
    :style="style"
  />
</template>

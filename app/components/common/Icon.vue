<script setup lang="ts">
import { Icon } from '@iconify/vue'

const props = defineProps<{
  icon: string
  size?: number | string
  color?: string
}>()
</script>

<template>
  <Icon 
    :icon="icon" 
    :width="size || '1em'" 
    :height="size || '1em'"
    :style="{ color: color }"
  />
</template>

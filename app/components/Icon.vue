<script setup lang="ts">
import { Icon, iconLoaded } from '@iconify/vue'

const props = defineProps<{
  icon: string
  size?: number | string
  color?: string
  style?: unknown
  errorIcon?: string
}>()

const noIcon = ref(false)
const style = computed(() => {
  const style = {
    color: props.color,
    ...(props.style || {})
  }
  if (noIcon.value) style.color = '#c3c4c7';
  return style
})

onMounted(async () => {
  if(props.errorIcon){
    noIcon.value = !(await iconLoaded(props.icon))
  }
})

</script>

<template>
  <Icon :icon="noIcon ? 'icon-park-outline:error-picture' : props.icon" :width="size || '1em'" :height="size || '1em'"
    :style="style" />
</template>

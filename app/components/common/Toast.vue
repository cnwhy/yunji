<script setup lang="ts">
const { message, isVisible, isError } = useToast()
</script>

<template>
  <Teleport to="body">
    <div 
      class="toast" 
      :class="{ show: isVisible }"
      :style="{ background: isError ? 'var(--danger)' : '#1e293b' }"
    >
      {{ message }}
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
/* 样式已在 main.scss 中定义 */
</style>

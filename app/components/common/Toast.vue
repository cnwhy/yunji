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

<style scoped>
/* 样式已在 main.css 中定义 */
</style>

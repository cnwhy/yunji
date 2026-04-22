<script setup lang="ts">
// 布局文件不再需要用户信息栏，已整合到页面头部
</script>

<template>
  <div>
    <slot />
    <CommonToast />
  </div>
</template>

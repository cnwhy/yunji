<template>
  <div>
    <div>Test Page</div>
    <div>{{ title }}</div>
    <button @click="title += '1'">Click Me</button>
  </div>
</template>
<script setup lang="ts">
    const title = ref("test page")
    useHead({ title })
</script>

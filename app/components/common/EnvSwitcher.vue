<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { Environment } from '~/types/database'

const props = defineProps<{
  environments: Environment[]
  currentEnvId: string | null
}>()

const emit = defineEmits<{
  change: [envId: string]
}>()

const showDropdown = ref(false)
const envSwitcherRef = ref<HTMLElement | null>(null)

const currentEnv = computed(() => {
  return props.environments.find(e => e.id === props.currentEnvId)
})

const handleSelect = (envId: string) => {
  emit('change', envId)
  showDropdown.value = false
}

const toggleDropdown = () => {
  showDropdown.value = !showDropdown.value
}

const handleClickOutside = (e: MouseEvent) => {
  if (showDropdown.value && envSwitcherRef.value && !envSwitcherRef.value.contains(e.target as Node)) {
    showDropdown.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<template>
  <div ref="envSwitcherRef" class="env-switcher">
    <!-- 桌面端：按钮组 -->
    <div class="env-switcher-desktop">
      <button
        v-for="env in environments"
        :key="env.id"
        class="env-btn"
        :class="{ active: env.id === currentEnvId }"
        @click="emit('change', env.id)"
        :role="'tab'"
        :aria-selected="env.id === currentEnvId"
        :style="{ '--env-color': env.color || '#6366f1' }"
      >
        {{ env.name }}
      </button>
    </div>
    
    <!-- 移动端：下拉选择 -->
    <div class="env-switcher-mobile">
      <button class="env-mobile-btn" @click="toggleDropdown" :style="{ '--env-color': currentEnv?.color || '#6366f1' }">
        <span class="env-current">{{ currentEnv?.name || '选择环境' }}</span>
        <svg class="env-arrow" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
      
      <div v-show="showDropdown" class="env-dropdown">
        <button
          v-for="env in environments"
          :key="env.id"
          class="env-dropdown-item"
          :class="{ active: env.id === currentEnvId }"
          @click="handleSelect(env.id)"
          :style="{ '--env-color': env.color || '#6366f1' }"
        >
          <span class="env-item-left">
            <span>{{ env.name }}</span>
          </span>
          <svg v-if="env.id === currentEnvId" class="env-check" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.env-switcher-desktop {
  padding: 2px;
  display: flex;
  gap: 4px;
}

.env-switcher-mobile {
  display: none;
  position: relative;
}

.env-mobile-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 25%, transparent);
  color: var(--text);
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.2s;
}

.env-mobile-btn:hover {
  border-color: var(--primary);
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 35%, transparent);
}

.env-current {
  font-weight: 500;
}

.env-arrow {
  transition: transform 0.2s;
}

.env-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  padding: 4px;
  z-index: 100;
  animation: dropdownFade 0.2s ease;
}

@keyframes dropdownFade {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.env-dropdown-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 0.9rem;
  cursor: pointer;
  border-radius: 6px;
  text-align: left;
  transition: all 0.2s;
}

.env-dropdown-item:hover {
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 25%, transparent);
}

.env-dropdown-item.active {
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 35%, transparent);
  color: var(--primary);
  font-weight: 500;
}

.env-item-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.env-check {
  color: var(--primary);
}

/* 响应式 */
@media (max-width: 768px) {
  .env-switcher-desktop {
    display: none;
  }
  
  .env-switcher-mobile {
    display: block;
  }
}
</style>

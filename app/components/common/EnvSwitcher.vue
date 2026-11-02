<script setup lang="ts">
import { computed } from 'vue'
import type { Environment } from '~/types/database'
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal } from 'reka-ui'

const props = defineProps<{
  environments: Environment[]
  currentEnvId: string | null
}>()

const emit = defineEmits<{
  change: [envId: string]
}>()

const { t } = useI18n()

const currentEnv = computed(() => {
  return props.environments.find(e => e.id === props.currentEnvId)
})

const handleSelect = (envId: string) => {
  emit('change', envId)
}
</script>

<template>
  <div class="env-switcher">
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
      <DropdownMenuRoot>
        <DropdownMenuTrigger as-child>
          <button class="env-mobile-btn" :style="{ '--env-color': currentEnv?.color || '#6366f1' }">
            <span class="env-current">{{ currentEnv?.name || t('envSwitcher.selectEnv') }}</span>
            <Icon class="env-arrow" icon="mdi:chevron-down" :width="16" :height="16" />
          </button>
        </DropdownMenuTrigger>
        
        <DropdownMenuPortal>
          <DropdownMenuContent 
            class="env-dropdown reka-dropdown-content"
            :side-offset="4"
            align="center"
            :collision-padding="16"
          >
            <DropdownMenuItem
              v-for="env in environments"
              :key="env.id"
              class="env-dropdown-item"
              :class="{ active: env.id === currentEnvId }"
              @select="handleSelect(env.id)"
              :style="{ '--env-color': env.color || '#6366f1' }"
            >
              <span class="env-item-left">
                <span>{{ env.name }}</span>
              </span>
              <Icon v-if="env.id === currentEnvId" class="env-check" icon="mdi:check" :width="16" :height="16" />
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
    </div>
  </div>
</template>

<style>
/* Reka UI DropdownMenu 需要全局样式，因为使用 Portal 渲染到 body */
.env-dropdown.reka-dropdown-content {
  background: var(--bg-card) !important;
  border: 1px solid var(--border) !important;
  border-radius: 8px !important;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
  padding: 4px !important;
  z-index: 9999 !important;
  min-width: 200px;
  max-width: calc(100vw - 32px);
  animation: dropdownFade 0.2s ease;
}

.env-dropdown.reka-dropdown-content:focus {
  outline: none;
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

.env-dropdown .env-dropdown-item {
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
  outline: none;
}

.env-dropdown .env-dropdown-item:hover,
.env-dropdown .env-dropdown-item[data-highlighted] {
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 25%, transparent);
}

.env-dropdown .env-dropdown-item.active {
  background-color: color-mix(in srgb, var(--env-color, #6366f1) 35%, transparent);
  color: var(--primary);
  font-weight: 500;
}

.env-dropdown .env-item-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.env-dropdown .env-check {
  color: var(--primary);
}
</style>

<style scoped lang="scss">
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

  &:hover {
    border-color: var(--primary);
    background-color: color-mix(in srgb, var(--env-color, #6366f1) 35%, transparent);
  }
}

.env-current {
  font-weight: 500;
}

.env-arrow {
  transition: transform 0.2s;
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

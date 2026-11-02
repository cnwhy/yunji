<script setup lang="ts">
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal
} from 'reka-ui'

const { t, locale, setLocale, languages, currentLanguage } = useI18n()

// 是否显示当前语言名称、是否填充整行，由调用方入参控制，默认不显示名称
defineProps<{ showName?: boolean; fill?: boolean }>()
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <button
        type="button"
        class="lang-menu-trigger"
        :class="{ fill }"
        :title="t('lang.switch')"
        @click.stop
      >
        <Icon icon="mdi:translate" :width="16" :height="16" />
        <span v-if="showName" class="lang-menu-label">{{ currentLanguage?.label }}</span>
        <Icon icon="mdi:chevron-down" :width="12" :height="12" />
      </button>
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <DropdownMenuContent
        class="lang-menu-content reka-dropdown-content"
        :side-offset="4"
        align="start"
        :collision-padding="8"
      >
        <DropdownMenuItem
          v-for="lang in languages"
          :key="lang.lang"
          class="lang-menu-item"
          :class="{ active: locale === lang.lang }"
          @select="setLocale(lang.lang)"
        >
          <span>{{ lang.label }}</span>
          <Icon v-if="locale === lang.lang" icon="mdi:check" :width="14" :height="14" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style lang="scss">
/* Reka UI DropdownMenu 内容渲染到 body，需要全局样式 */
.lang-menu-content.reka-dropdown-content {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  padding: 4px;
  z-index: 9999;
  min-width: 140px;
  animation: langMenuFade 0.15s ease;
}

.lang-menu-content.reka-dropdown-content:focus {
  outline: none;
}

@keyframes langMenuFade {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.lang-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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

  &:hover,
  &[data-highlighted] {
    background: var(--hover-bg);
    color: var(--primary);
  }

  &.active {
    background: rgba(59, 130, 246, 0.1);
    color: var(--primary);
    font-weight: 500;
  }
}
</style>

<style scoped lang="scss">
.lang-menu-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    background: var(--hover-bg);
    color: var(--primary);
  }

  .lang-menu-label {
    max-width: 90px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.fill {
    display: flex;
    width: 100%;
    padding: 10px 12px;
    gap: 10px;
    text-align: left;

    .lang-menu-label {
      flex: 1;
      max-width: none;
    }
  }
}
</style>

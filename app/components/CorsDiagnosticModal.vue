<script setup lang="ts">
import Dialog from '~/components/common/Dialog.vue'

const { diagnostic, clearDiagnostic } = useIconSourceToggle()
const { t } = useI18n()

const open = computed(() => diagnostic.value !== null)
const EXT_DOWNLOAD_URL = 'https://github.com/cnwhy/yunji-collection/releases'

function handleClose() {
  clearDiagnostic()
}
</script>

<template>
  <Dialog
    :model-value="open"
    :title="t('corsDiagnostic.title')"
    :max-width="'520px'"
    @update:model-value="(v) => { if (!v) handleClose() }"
  >
    <template v-if="diagnostic === 'not-installed'">
      <div class="diag-badge diag-badge-error">
        <Icon icon="mdi:extension-off" :width="28" :height="28" />
      </div>
      <p class="diag-state-title">{{ t('corsDiagnostic.notInstalled.title') }}</p>
      <p class="diag-desc">{{ t('corsDiagnostic.notInstalled.desc') }}</p>
      <ol class="diag-steps">
        <li>{{ t('corsDiagnostic.notInstalled.step1') }}</li>
        <li>{{ t('corsDiagnostic.notInstalled.step2') }}</li>
        <li>{{ t('corsDiagnostic.notInstalled.step3') }}</li>
        <li>{{ t('corsDiagnostic.notInstalled.step4') }}</li>
      </ol>
      <a
        class="diag-download"
        :href="EXT_DOWNLOAD_URL"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon icon="mdi:download" :width="18" :height="18" />
        <span>{{ t('corsDiagnostic.download') }}</span>
      </a>
    </template>
    <template v-else-if="diagnostic === 'installed-not-allowed'">
      <div class="diag-badge diag-badge-warn">
        <Icon icon="mdi:link-variant-off" :width="28" :height="28" />
      </div>
      <p class="diag-state-title">{{ t('corsDiagnostic.installedNotAllowed.title') }}</p>
      <p class="diag-desc">{{ t('corsDiagnostic.installedNotAllowed.desc') }}</p>
    </template>

    <template #footer>
      <button type="button" class="btn btn-primary" @click="handleClose">
        {{ t('corsDiagnostic.gotIt') }}
      </button>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.diag-badge {
  width: 52px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  margin: 0 auto 14px;

  &-error {
    background: color-mix(in srgb, var(--danger) 15%, transparent);
    color: var(--danger);
  }

  &-warn {
    background: color-mix(in srgb, #f59e0b 15%, transparent);
    color: #f59e0b;
  }
}

.diag-state-title {
  margin: 0 0 8px;
  text-align: center;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.diag-desc {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
  text-align: center;
}

.diag-steps {
  margin: 0 0 16px;
  padding-left: 20px;
  font-size: 13px;
  line-height: 1.9;
  color: var(--text-secondary);

  li {
    padding-left: 2px;
  }
}

.diag-download {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--primary);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.2s;

  &:hover {
    border-color: var(--primary);
    background: var(--hover-bg);
  }
}
</style>

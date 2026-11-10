import { ref } from 'vue'
import { useIconSourceSettings } from '~/composables/useIconSourceSettings'
import { useBrowserIconFetcher } from '~/composables/useBrowserIconFetcher'

// 图标来源切换（含开启前的跨域预检）。设置面板与浮动工具条共用同一份流程。
export function useIconSourceToggle() {
  const { preferBrowser, togglePreferBrowser } = useIconSourceSettings()
  const { checkCrossOriginAllowed } = useBrowserIconFetcher()
  const { showToast } = useToast()
  const { t } = useI18n()

  const isCheckingCors = ref(false)

  async function toggleIconSourceWithCheck() {
    if (isCheckingCors.value) return

    if (preferBrowser.value) {
      togglePreferBrowser(false)
      showToast(t('manageSettings.switchedServer'))
      return
    }

    isCheckingCors.value = true
    try {
      const allowed = await checkCrossOriginAllowed()
      if (!allowed) {
        showToast(t('manageSettings.corsRequired'), true)
        return
      }
      togglePreferBrowser(true)
      showToast(t('manageSettings.browserEnabled'))
    } finally {
      isCheckingCors.value = false
    }
  }

  return { isCheckingCors, toggleIconSourceWithCheck }
}

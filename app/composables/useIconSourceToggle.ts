import { ref } from 'vue'
import { useIconSourceSettings } from '~/composables/useIconSourceSettings'
import { useBrowserIconFetcher } from '~/composables/useBrowserIconFetcher'

export type CorsDiagnosticState = 'installed-not-allowed' | 'not-installed'

// 模块级单例：诊断弹窗状态，全应用共享（与 useToast 同模式）
const diagnostic = ref<CorsDiagnosticState | null>(null)

interface CollectionMarker {
  installed?: boolean
}

/**
 * 检测「云笈收藏助手」扩展是否已安装。
 * 扩展的 content script 会在 document_start 注入 window.__yunjiCollection 标记，
 * 此处轮询几次兼容注入时序；标记缺失视为未安装（含旧版本扩展）。
 */
async function detectCollectionExtension(): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const marker = (window as unknown as { __yunjiCollection?: CollectionMarker }).__yunjiCollection
    if (marker?.installed) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return false
}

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
        // 区分"未安装扩展"与"已安装但当前站点未放开跨域"，打开诊断弹窗
        diagnostic.value = (await detectCollectionExtension()) ? 'installed-not-allowed' : 'not-installed'
        return
      }
      togglePreferBrowser(true)
      showToast(t('manageSettings.browserEnabled'))
    } finally {
      isCheckingCors.value = false
    }
  }

  function clearDiagnostic() {
    diagnostic.value = null
  }

  return { isCheckingCors, toggleIconSourceWithCheck, diagnostic, clearDiagnostic }
}

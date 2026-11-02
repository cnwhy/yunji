/**
 * 全局插件：渲染前确保当前语言消息已加载（SSR / 客户端均生效），
 * 并把当前语言同步到 <html lang>
 */
import { loadMessages } from '~/i18n'

export default defineNuxtPlugin(async () => {
  const { locale } = useI18n()
  await loadMessages(locale.value)
  useHead({
    htmlAttrs: {
      lang: computed(() => locale.value)
    }
  })
})

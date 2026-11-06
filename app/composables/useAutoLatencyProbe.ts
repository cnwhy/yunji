import { onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useLatencyProbe } from './useLatencyProbe'
import { useLatencySettings } from './useLatencySettings'

export function useAutoLatencyProbe(url: Ref<string>, visible: Ref<boolean>) {
  const { enabled, autoDetect, autoRefresh, refreshInterval } = useLatencySettings()
  const { getResult, isFresh, probe } = useLatencyProbe()
  const pageVisible = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  let generation = 0

  const canRun = () => enabled.value && visible.value && pageVisible.value && !!url.value

  function clearTimer() {
    generation++
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function schedule() {
    clearTimer()
    if (!canRun()) return

    const target = url.value
    const initialCheck = autoDetect.value && !isFresh(target)
    if (!initialCheck && !autoRefresh.value) return

    const measuredAt = getResult(target)?.measuredAt ?? Date.now()
    const remaining = initialCheck ? 0 : Math.max(0, refreshInterval.value * 1000 - (Date.now() - measuredAt))
    const ticket = generation
    timer = setTimeout(async () => {
      timer = null
      await probe(target, {
        force: autoRefresh.value,
        shouldRun: () => ticket === generation && canRun()
      })
      if (ticket === generation && autoRefresh.value) schedule()
    }, remaining + 2000 + Math.random() * 3000)
  }

  const updateVisibility = () => { pageVisible.value = !document.hidden }

  watch([
    url, visible, enabled, autoDetect, autoRefresh, refreshInterval, pageVisible,
    () => getResult(url.value)?.measuredAt
  ], schedule)

  onMounted(() => {
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
  })

  onUnmounted(() => {
    clearTimer()
    document.removeEventListener('visibilitychange', updateVisibility)
  })
}

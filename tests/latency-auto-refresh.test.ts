import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, ref, type EffectScope } from 'vue'
import { useAutoLatencyProbe } from '../app/composables/useAutoLatencyProbe'

const hooks = vi.hoisted(() => ({ mounted: [] as Array<() => void>, unmounted: [] as Array<() => void> }))
vi.mock('vue', async (original) => ({
  ...await original<typeof import('vue')>(),
  onMounted: (fn: () => void) => hooks.mounted.push(fn),
  onUnmounted: (fn: () => void) => hooks.unmounted.push(fn)
}))

const settings = { enabled: ref(true), autoDetect: ref(true), autoRefresh: ref(false), refreshInterval: ref(10) }
const results = reactive(new Map<string, { measuredAt: number }>())
const probe = vi.fn(async (url: string, options: { shouldRun: () => boolean }) => {
  if (!options.shouldRun()) return null
  const result = { measuredAt: Date.now() }
  results.set(url, result)
  return result
})
vi.mock('../app/composables/useLatencySettings', () => ({ useLatencySettings: () => settings }))
vi.mock('../app/composables/useLatencyProbe', () => ({
  useLatencyProbe: () => ({
    getResult: (url: string) => results.get(url),
    isFresh: (url: string) => results.has(url) && Date.now() - results.get(url)!.measuredAt < 300_000,
    probe
  })
}))

let scopes: EffectScope[]
let page: EventTarget & { hidden: boolean }
function mount(url = ref('https://example.com'), visible = ref(true)) {
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => useAutoLatencyProbe(url, visible))
  hooks.mounted.splice(0).forEach(fn => fn())
  return { url, visible }
}
async function advance(ms: number) {
  await nextTick()
  await vi.advanceTimersByTimeAsync(ms)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-06T00:00:00Z'))
  vi.spyOn(Math, 'random').mockReturnValue(0)
  settings.enabled.value = true
  settings.autoDetect.value = true
  settings.autoRefresh.value = false
  settings.refreshInterval.value = 10
  results.clear()
  probe.mockClear()
  scopes = []
  hooks.mounted.length = 0
  hooks.unmounted.length = 0
  page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
})

afterEach(() => {
  hooks.unmounted.forEach(fn => fn())
  scopes.forEach(scope => scope.stop())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('延迟自动调度', () => {
  it('默认只检测一次并复用五分钟内的缓存', async () => {
    const card = mount()
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(1)
    expect(probe.mock.calls[0]![1]).toMatchObject({ force: false })
    card.visible.value = false
    await nextTick()
    card.visible.value = true
    await advance(60_000)
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('关闭自动检测与实时刷新后不发请求', async () => {
    settings.autoDetect.value = false
    mount()
    await advance(400_000)
    expect(probe).not.toHaveBeenCalled()
  })

  it('按间隔强制刷新，不受五分钟缓存限制', async () => {
    settings.autoRefresh.value = true
    mount()
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(1)
    await advance(12_000)
    expect(probe).toHaveBeenCalledTimes(2)
    expect(probe.mock.calls[1]![1]).toMatchObject({ force: true })
  })

  it('可独立启用周期刷新，不在加载后立即自动检测', async () => {
    settings.autoDetect.value = false
    settings.autoRefresh.value = true
    mount()
    await advance(2000)
    expect(probe).not.toHaveBeenCalled()
    await advance(10_000)
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('初始后台不检测，回到前台后恢复', async () => {
    page.hidden = true
    mount()
    await advance(60_000)
    expect(probe).not.toHaveBeenCalled()
    page.hidden = false
    page.dispatchEvent(new Event('visibilitychange'))
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('离屏暂停，重新进入视口恢复周期刷新', async () => {
    settings.autoRefresh.value = true
    const card = mount()
    await advance(2000)
    card.visible.value = false
    await advance(60_000)
    expect(probe).toHaveBeenCalledTimes(1)
    card.visible.value = true
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('隐藏页面使已排队任务失效，返回前台错峰恢复', async () => {
    settings.autoRefresh.value = true
    mount()
    await advance(2000)
    const guard = probe.mock.calls[0]![1].shouldRun
    page.hidden = true
    page.dispatchEvent(new Event('visibilitychange'))
    await advance(60_000)
    expect(guard()).toBe(false)
    expect(probe).toHaveBeenCalledTimes(1)
    page.hidden = false
    page.dispatchEvent(new Event('visibilitychange'))
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('关闭本机开关清理定时器，重新开启恢复', async () => {
    settings.autoRefresh.value = true
    mount()
    await advance(1000)
    settings.enabled.value = false
    await advance(60_000)
    expect(probe).not.toHaveBeenCalled()
    settings.enabled.value = true
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('切换URL取消旧调度，清空URL后不再检测', async () => {
    const card = mount()
    await advance(1000)
    card.url.value = 'https://example.org'
    await advance(2000)
    expect(probe).toHaveBeenCalledTimes(1)
    expect(probe.mock.calls[0]![0]).toBe('https://example.org')
    card.url.value = ''
    await advance(60_000)
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('改变间隔后重排；关闭实时刷新后停止', async () => {
    settings.autoRefresh.value = true
    mount()
    await advance(2000)
    settings.refreshInterval.value = 30
    await advance(12_000)
    expect(probe).toHaveBeenCalledTimes(1)
    await advance(20_000)
    expect(probe).toHaveBeenCalledTimes(2)
    settings.autoRefresh.value = false
    await advance(60_000)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('手动测速更新共享缓存后，周期计时从新结果开始', async () => {
    settings.autoRefresh.value = true
    mount()
    await advance(2000)
    await advance(8000)
    results.set('https://example.com', { measuredAt: Date.now() })
    await advance(4000)
    expect(probe).toHaveBeenCalledTimes(1)
    await advance(8000)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('卸载后清除定时器和页面监听', async () => {
    const remove = vi.spyOn(page, 'removeEventListener')
    mount()
    await advance(1000)
    hooks.unmounted.forEach(fn => fn())
    scopes.forEach(scope => scope.stop())
    await advance(60_000)
    expect(probe).not.toHaveBeenCalled()
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
  })
})

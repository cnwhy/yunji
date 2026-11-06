import { afterEach, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useInViewport } from '../app/composables/useInViewport'

afterEach(() => vi.unstubAllGlobals())

it('同一卡片的图标预加载与严格视口检测互不覆盖，卸载分别清理', () => {
  const mounted: Array<() => void> = []
  const unmounted: Array<() => void> = []
  const observers = new Map<string, {
    emit: (entries: Array<{ target: object; isIntersecting: boolean }>) => void
    observe: ReturnType<typeof vi.fn>
    unobserve: ReturnType<typeof vi.fn>
  }>()
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('onUnmounted', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('IntersectionObserver', class {
    observe = vi.fn()
    unobserve = vi.fn()
    constructor(public emit: (entries: Array<{ target: object; isIntersecting: boolean }>) => void, options: { rootMargin: string }) {
      observers.set(options.rootMargin, this)
    }
  })
  const target = ref({} as Element)
  const icon = useInViewport(target, { rootMargin: '200px' })
  const ping = useInViewport(target, { rootMargin: '0px' })
  mounted.forEach(fn => fn())

  observers.get('200px')!.emit([{ target: target.value, isIntersecting: true }])
  expect(icon.hasBeenVisible.value).toBe(true)
  expect(ping.isVisible.value).toBe(false)
  observers.get('0px')!.emit([{ target: target.value, isIntersecting: true }])
  expect(ping.isVisible.value).toBe(true)
  observers.get('0px')!.emit([{ target: target.value, isIntersecting: false }])
  expect(ping.isVisible.value).toBe(false)
  expect(icon.isVisible.value).toBe(true)

  unmounted[0]!()
  expect(observers.get('200px')!.unobserve).toHaveBeenCalledWith(target.value)
  observers.get('0px')!.emit([{ target: target.value, isIntersecting: true }])
  expect(ping.isVisible.value).toBe(true)
  unmounted[1]!()
  expect(observers.get('0px')!.unobserve).toHaveBeenCalledWith(target.value)
})

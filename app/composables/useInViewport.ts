type IntersectHandler = (isIntersecting: boolean) => void

// 同一 rootMargin 的所有卡片共享一个 IntersectionObserver
const observers = new Map<string, IntersectionObserver>()
const handlers = new Map<string, WeakMap<Element, IntersectHandler>>()

function getSharedObserver(rootMargin: string): IntersectionObserver {
  const existing = observers.get(rootMargin)
  if (existing) return existing

  const observerHandlers = new WeakMap<Element, IntersectHandler>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        observerHandlers.get(entry.target)?.(entry.isIntersecting)
      }
    },
    { rootMargin }
  )
  handlers.set(rootMargin, observerHandlers)
  observers.set(rootMargin, observer)
  return observer
}

/**
 * 跟踪元素是否进入视口，所有实例共享同一个观察器。
 * - isVisible: 当前是否在视口内（可反复切换）
 * - hasBeenVisible: 是否曾经进入过视口（只置为 true 一次）
 */
export const useInViewport = (
  target: Ref<Element | null | undefined>,
  options: { rootMargin?: string } = {}
) => {
  const rootMargin = options.rootMargin ?? '200px'
  const isVisible = ref(false)
  const hasBeenVisible = ref(false)
  let observed: Element | null = null

  const handleIntersect: IntersectHandler = (isIntersecting) => {
    isVisible.value = isIntersecting
    if (isIntersecting) hasBeenVisible.value = true
  }

  onMounted(() => {
    const el = target.value
    if (!el || typeof IntersectionObserver === 'undefined') {
      isVisible.value = true
      hasBeenVisible.value = true
      return
    }

    observed = el
    const observer = getSharedObserver(rootMargin)
    handlers.get(rootMargin)!.set(el, handleIntersect)
    observer.observe(el)
  })

  onUnmounted(() => {
    if (!observed) return
    handlers.get(rootMargin)?.delete(observed)
    observers.get(rootMargin)?.unobserve(observed)
    observed = null
  })

  return { isVisible, hasBeenVisible }
}

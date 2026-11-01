/**
 * 延迟检测总开关
 *
 * 仅存浏览器本地（localStorage），不落服务端、不随账号同步。
 * 关闭后不再发起任何延迟检测请求，卡片也不显示延迟。
 */

import { ref } from 'vue'

const STORAGE_KEY = 'latency-enabled'

// 模块级单例：全应用共享同一份开关状态
const enabled = ref(true)
let loaded = false

function ensureLoaded() {
  if (loaded) return
  loaded = true
  if (!import.meta.client) return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === '0' || raw === 'false') {
      enabled.value = false
    }
  } catch {
    // 读取失败时保持默认开启
  }
}

export const useLatencySettings = () => {
  ensureLoaded()

  const setEnabled = (value: boolean) => {
    enabled.value = value
    if (!import.meta.client) return
    try {
      localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
    } catch {
      console.warn('[LatencySettings] localStorage 写入失败')
    }
  }

  const toggleEnabled = () => setEnabled(!enabled.value)

  return { enabled, setEnabled, toggleEnabled }
}

/** 供非组件环境（如测速器内部）同步读取 */
export function isLatencyEnabled(): boolean {
  ensureLoaded()
  return enabled.value
}

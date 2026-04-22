/**
 * Toast 提示 Composable
 */

// 使用全局状态，确保所有地方共享同一个实例
const message = ref('')
const isVisible = ref(false)
const isError = ref(false)
let timeoutId: NodeJS.Timeout | null = null

export const useToast = () => {
  // 显示 Toast
  const showToast = (msg: string, error: boolean = false, duration: number = 2000) => {
    // 清除之前的定时器
    if (timeoutId) {
      clearTimeout(timeoutId)
    }

    message.value = msg
    isError.value = error
    isVisible.value = true

    // 自动隐藏
    timeoutId = setTimeout(() => {
      isVisible.value = false
    }, duration)
  }

  return {
    message,
    isVisible,
    isError,
    showToast
  }
}

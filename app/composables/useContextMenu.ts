// 全局右键菜单管理器
// 确保同一时间只有一个右键菜单显示

let activeMenuId = 0
const listeners: Set<(id: number) => void> = new Set()

export function useContextMenu() {
  const currentId = ref(0)
  
  // 激活当前菜单
  const activate = () => {
    activeMenuId++
    currentId.value = activeMenuId
    // 通知所有监听者
    listeners.forEach(listener => listener(activeMenuId))
  }
  
  // 检查是否是当前活动菜单
  const isActive = () => {
    return currentId.value === activeMenuId
  }
  
  // 注册监听器
  onMounted(() => {
    const listener = (id: number) => {
      if (id !== currentId.value && currentId.value !== 0) {
        // 如果有新的菜单激活，关闭当前菜单
        currentId.value = 0
      }
    }
    listeners.add(listener)
    
    onUnmounted(() => {
      listeners.delete(listener)
    })
  })
  
  return {
    activate,
    isActive,
    currentId
  }
}

/**
 * 拖拽排序 Composable
 */
export const useDragSort = () => {
  const draggedItem = ref<{ id: string; type: string } | null>(null)
  const dragOverItem = ref<string | null>(null)

  // 开始拖拽
  const handleDragStart = (e: DragEvent, id: string, type: string = 'site') => {
    draggedItem.value = { id, type }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
    }
    
    // 添加拖拽样式
    const target = e.target as HTMLElement
    target.classList.add('dragging')
  }

  // 拖拽经过
  const handleDragOver = (e: DragEvent, id: string) => {
    e.preventDefault()
    if (draggedItem.value && draggedItem.value.id !== id) {
      dragOverItem.value = id
    }
  }

  // 离开拖拽区域
  const handleDragLeave = () => {
    dragOverItem.value = null
  }

  // 放置
  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    dragOverItem.value = null
    
    if (!draggedItem.value) return null
    
    const result = {
      draggedId: draggedItem.value.id,
      targetId: (e.target as HTMLElement).closest('[data-id]')?.getAttribute('data-id')
    }
    
    // 清除拖拽样式
    document.querySelectorAll('.dragging').forEach(el => {
      el.classList.remove('dragging')
    })
    
    draggedItem.value = null
    return result
  }

  // 拖拽结束
  const handleDragEnd = (e: DragEvent) => {
    // 清除所有拖拽样式
    document.querySelectorAll('.dragging').forEach(el => {
      el.classList.remove('dragging')
    })
    document.querySelectorAll('.drag-over').forEach(el => {
      el.classList.remove('drag-over')
    })
    
    draggedItem.value = null
    dragOverItem.value = null
  }

  return {
    draggedItem,
    dragOverItem,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd
  }
}

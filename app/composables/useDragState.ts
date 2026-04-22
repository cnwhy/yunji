/**
 * 全局拖拽状态管理
 * 用于跨组件共享拖拽信息
 */

interface DragState {
  draggedSiteId: string | null
  draggedSourceCategoryId: string | null
}

const dragState: DragState = {
  draggedSiteId: null,
  draggedSourceCategoryId: null
}

export const useDragState = () => {
  const setDragState = (siteId: string, categoryId: string | null) => {
    dragState.draggedSiteId = siteId
    dragState.draggedSourceCategoryId = categoryId
  }

  const clearDragState = () => {
    dragState.draggedSiteId = null
    dragState.draggedSourceCategoryId = null
  }

  const getDragState = () => ({
    draggedSiteId: dragState.draggedSiteId,
    draggedSourceCategoryId: dragState.draggedSourceCategoryId
  })

  return {
    setDragState,
    clearDragState,
    getDragState
  }
}

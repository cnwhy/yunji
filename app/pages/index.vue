<script setup lang="ts">
import { DataService } from '~/services/dataService'
import EnvSwitcher from '~/components/common/EnvSwitcher.vue'
import CategorySection from '~/components/site/CategorySection.vue'
import Toast from '~/components/common/Toast.vue'
import SiteModal from '~/components/modal/SiteModal.vue'
import ManageModal from '~/components/modal/ManageModal.vue'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'
import { Icon } from '@iconify/vue'

const DRAG_SORT_STEP = 100

// 首页 - SSR 数据预加载
const appStore = useAppStore()
const { showToast } = useToast()
const { theme, toggleTheme } = useTheme()

// 模态框状态
const showSiteModal = ref(false)
const showManageModal = ref(false)
const showDeleteConfirm = ref(false)
const deletingSiteId = ref<string | null>(null)
const editingSiteId = ref<string | null>(null)
const preCategoryId = ref<string | null>(null)
const cloneData = ref<{
  name: string
  categoryId: string | null
  icon: string | null
  remark: string | null
  urls: Array<{ environment_id: string; url: string }>
} | null>(null)

// 服务端预加载数据
if (process.server) {
  await appStore.loadData()
}

// 客户端 hydration
if (process.client) {
  // 如果数据为空,加载数据(loadData 内部会处理环境ID恢复)
  if (appStore.sites.length === 0) {
    await appStore.loadData()
  } else {
    // 数据已从服务端预加载,确保环境ID已恢复
    // 如果 currentEnvId 还未设置,立即恢复
    if (!appStore.currentEnvId) {
      appStore.initCurrentEnv()
    }
    
    // 验证恢复的环境ID是否有效
    if (!appStore.currentEnvId || !appStore.environments.some(e => e.id === appStore.currentEnvId)) {
      const firstEnv = appStore.environments[0]
      if (firstEnv) {
        appStore.setCurrentEnv(firstEnv.id)
      }
    }
  }
}

// 页面标题
useHead({
  title: '云笈 - 导航管理器',
  meta: [
    { name: 'description', content: '云笈 - 一个现代化的动态导航管理工具，收藏珍贵网络资源的数字书箱' }
  ]
})

// 按分类分组的网站
const sitesByCategory = computed(() => {
  const grouped: Record<string, { name: string; sites: typeof appStore.sites }> = {}

  // 添加已知分类
  appStore.categories.forEach(cat => {
    grouped[cat.id] = { name: cat.name, sites: [] }
  })

  // 添加未分类
  grouped['__uncategorized__'] = { name: '未分类', sites: [] }

  // 分配网站到分类
  appStore.sites.forEach(site => {
    const catId = appStore.categories.some(c => c.id === site.category_id)
      ? site.category_id || '__uncategorized__'
      : '__uncategorized__'

    if (!grouped[catId]) {
      grouped[catId] = { name: '未知分类', sites: [] }
    }
    grouped[catId].sites.push(site)
  })

  return grouped
})

// 处理环境切换
const handleEnvChange = (envId: string) => {
  appStore.setCurrentEnv(envId)
}

// 处理添加网站
const handleAddSite = (categoryId: string) => {
  editingSiteId.value = null
  preCategoryId.value = categoryId || null
  showSiteModal.value = true
}

// 处理编辑网站
const handleEditSite = (siteId: string) => {
  editingSiteId.value = siteId
  preCategoryId.value = null
  showSiteModal.value = true
}

// 处理删除网站
const handleDeleteSite = (siteId: string) => {
  deletingSiteId.value = siteId
  showDeleteConfirm.value = true
}

// 确认删除网站
const confirmDeleteSite = async () => {
  if (!deletingSiteId.value) return
  
  try {
    const dataService = new DataService()
    await dataService.deleteSite(deletingSiteId.value)
    await appStore.refreshData()
    showToast('已删除')
  } catch (err: any) {
    showToast(err.message || '删除失败', true)
  } finally {
    showDeleteConfirm.value = false
    deletingSiteId.value = null
  }
}

// 处理克隆网站
const handleCloneSite = (site: typeof appStore.sites[0]) => {
  // 准备克隆数据
  cloneData.value = {
    name: `${site.name} (副本)`,
    categoryId: site.category_id || null,
    icon: site.icon || null,
    remark: site.remark || null,
    urls: site.site_urls?.map(u => ({
      environment_id: u.environment_id,
      url: u.url
    })) || []
  }

  // 打开添加模态框
  editingSiteId.value = null
  preCategoryId.value = site.category_id
  showSiteModal.value = true
}

// 处理网站重排序
const handleReorderSites = async (categoryId: string, reorderedSites: typeof appStore.sites) => {
  try {
    const dataService = new DataService()

    // 创建一个新的 sites 数组，保持其他分类的站点不变
    const updatedSites = [...appStore.sites]

    reorderedSites.forEach((item, index) => {
      item.sort_order = index * DRAG_SORT_STEP
    })

    // 找到当前分类的所有站点 ID
    const reorderedIds = new Set(reorderedSites.map(s => s.id))

    // 移除当前分类的旧站点
    const otherSites = updatedSites.filter(s => !reorderedIds.has(s.id))

    // 合并：其他站点 + 新排序的站点
    appStore.sites = [...otherSites, ...reorderedSites]

    // 批量更新排序到服务器
    await dataService.batchUpdateSortOrder('sites', reorderedSites)


    showToast('排序已更新')
  } catch (err: any) {
    showToast(err.message || '排序失败', true)
  }
}

// 处理跨分类拖拽
const handleDropCrossCategory = async (
  draggedSiteId: string,
  sourceCategoryId: string | null,
  targetCategoryId: string,
  targetSiteId: string
) => {
  console.log('[处理跨分类拖拽]', {
    draggedSiteId,
    sourceCategoryId,
    targetCategoryId,
    targetSiteId
  })

  try {
    const dataService = new DataService()

    // 获取目标分类中的所有站点（按排序）
    const targetSites = appStore.sites.filter(site => {
      if (targetCategoryId === '__uncategorized__') {
        return !site.category_id || site.category_id === ''
      }
      return site.category_id === targetCategoryId
    }).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))

    console.log('[目标分类站点]', targetSites.map(s => ({
      id: s.id,
      name: s.name,
      sort_order: s.sort_order
    })))

    // 计算新的排序值
    let newSortOrder: number
    debugger
    if (targetSiteId === '__append_to_end__') {
      // 添加到末尾
      if (targetSites.length === 0) {
        newSortOrder = 0
      } else {
        const lastSortOrder = targetSites[targetSites.length - 1]?.sort_order || 0
        newSortOrder = lastSortOrder + DRAG_SORT_STEP
      }
    } else {
      // 插入到指定位置
      const targetIndex = targetSites.findIndex(s => s.id === targetSiteId)

      if (targetSites.length === 0) {
        newSortOrder = 0
      } else if (targetIndex === -1) {
        // 找不到目标站点，追加到最后
        const lastSortOrder = targetSites[targetSites.length - 1]?.sort_order || 0
        newSortOrder = lastSortOrder + DRAG_SORT_STEP
      } else if (targetIndex === 0) {
        // 插入到 targetSiteId 之前（即成为第一个）
        newSortOrder = (targetSites[0]?.sort_order || 0) - DRAG_SORT_STEP
      } else {
        // 插入到 targetSiteId 之前（即前一个站点和 targetSiteId 之间）
        const prevSortOrder = targetSites[targetIndex - 1]?.sort_order || 0
        const currSortOrder = targetSites[targetIndex]?.sort_order || 0
        newSortOrder = Math.floor((prevSortOrder + currSortOrder) / 2)
      }
    }
    console.log('[计算的新排序值]', newSortOrder)

    // 更新本地数据
    const activeSite = appStore.sites.find(s => s.id === draggedSiteId)
    if(!activeSite) return;
      activeSite.category_id = targetCategoryId === '__uncategorized__' ? null : targetCategoryId
      activeSite.sort_order = newSortOrder

      // 创建一个新的 sites 数组，保持其他分类的站点不变
      const updatedSites = [...appStore.sites]
      const reorderedSites = updatedSites.filter(s => s.category_id === activeSite.category_id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))

      reorderedSites.forEach((item, index) => {
        item.sort_order = index * DRAG_SORT_STEP
      })

      // 找到当前分类的所有站点 ID
      const reorderedIds = new Set(reorderedSites.map(s => s.id))

      // 移除当前分类的旧站点
      const otherSites = updatedSites.filter(s => !reorderedIds.has(s.id))

      // 合并：其他站点 + 新排序的站点
      appStore.sites = [...otherSites, ...reorderedSites]

    // // 更新站点分类和排序到服务器
    await dataService.moveSiteToCategory(
      draggedSiteId,
      targetCategoryId === '__uncategorized__' ? null : targetCategoryId,
      newSortOrder
    )
    await dataService.batchUpdateSortOrder('sites', reorderedSites)
        

    // // 重新加载数据以确保顺序正确
    await appStore.refreshData()

    showToast('操作成功')
  } catch (err: any) {
    console.error('跨分类拖拽失败:', err)
    showToast(err.message || '操作失败', true)
  }
}

// 处理右键菜单移动到分类
const handleMoveToCategory = async (siteId: string, targetCategoryId: string | null) => {
  try {
    const dataService = new DataService()

    // 获取目标分类中的所有站点（按排序）
    const targetSites = appStore.sites.filter(site => {
      if (!targetCategoryId) {
        return !site.category_id || site.category_id === ''
      }
      return site.category_id === targetCategoryId
    }).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))

    // 计算新的排序值（添加到末尾）
    let newSortOrder: number
    if (targetSites.length === 0) {
      newSortOrder = DRAG_SORT_STEP
    } else {
      const lastSortOrder = targetSites[targetSites.length - 1]?.sort_order || 0
      newSortOrder = lastSortOrder + DRAG_SORT_STEP
    }

    // 更新站点分类和排序到服务器
    await dataService.moveSiteToCategory(siteId, targetCategoryId, newSortOrder)

    // 重新加载数据
    await appStore.refreshData()

    showToast('站点已移动')
  } catch (err: any) {
    console.error('移动站点失败:', err)
    showToast(err.message || '移动站点失败', true)
  }
}

// 模态框保存成功回调
const handleModalSaved = () => {
  showSiteModal.value = false
  editingSiteId.value = null
  preCategoryId.value = null
  cloneData.value = null
}

// 打开管理模态框
const handleOpenManage = () => {
  showManageModal.value = true
  showMoreMenu.value = false
}

// 更多菜单状态
const showMoreMenu = ref(false)

// 切换更多菜单
const toggleMoreMenu = () => {
  showMoreMenu.value = !showMoreMenu.value
}

// 点击外部关闭菜单
const closeMoreMenu = () => {
  showMoreMenu.value = false
}

// 主题切换并关闭菜单
const handleToggleTheme = () => {
  toggleTheme()
  showMoreMenu.value = false
}
</script>

<template>
  <div @click="closeMoreMenu">
    <!-- 头部 -->
    <header class="app-header">
      <!-- 左侧：品牌 -->
      <div class="header-left">
        <div class="header-brand">
          <img class="brand-logo" src="/logo.svg" alt="云笈 Logo" />
          <h1 class="brand-title desktop-only">云笈</h1>
        </div>
        <!-- 桌面端环境切换 -->
        <div class="header-env desktop-only">
          <ClientOnly>
            <EnvSwitcher :environments="appStore.environments" :current-env-id="appStore.currentEnvId"
              @change="handleEnvChange" />
          </ClientOnly>
        </div>
      </div>

      <!-- 中间：移动端环境切换 -->
      <div class="header-center mobile-only">
        <ClientOnly>
          <EnvSwitcher :environments="appStore.environments" :current-env-id="appStore.currentEnvId"
            @change="handleEnvChange" />
        </ClientOnly>
      </div>

      <!-- 右侧：操作按钮 -->
      <div class="header-right">
        <!-- 添加按钮 -->
        <button class="btn btn-primary" @click="handleAddSite('')">
          <Icon icon="mdi:plus" :width="18" :height="18" /><span class="btn-text">添加</span>
        </button>

        <!-- 桌面端：直接显示按钮和用户信息 -->
        <div class="header-actions desktop-only">
          <button class="btn btn-icon" @click="handleOpenManage" title="管理分类和环境">
            <Icon icon="mdi:cog" :width="20" :height="20" />
          </button>
          <button class="btn btn-icon" @click="toggleTheme" :title="theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'">
            <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="20" :height="20" />
          </button>
        </div>

        <!-- 移动端：更多菜单 -->
        <div class="more-menu-wrapper mobile-only" @click.stop>
          <button class="btn btn-icon more-menu-btn" @click="toggleMoreMenu" title="更多选项">
            <Icon icon="mdi:dots-vertical" :width="20" :height="20" />
          </button>

          <!-- 下拉菜单 -->
          <div v-show="showMoreMenu" class="more-dropdown">
            <button @click="handleOpenManage">
              <Icon icon="mdi:cog" :width="18" :height="18" />
              <span>管理设置</span>
            </button>
            <button @click="handleToggleTheme">
              <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="18"
                :height="18" />
              <span>{{ theme === 'dark' ? '亮色主题' : '暗色主题' }}</span>
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- 主体内容 -->
    <main id="app">
      <div v-if="appStore.isLoading" class="loading">
        正在加载数据...
      </div>

      <div v-else-if="!appStore.sites.length" class="empty">
        暂无数据，点击右上角添加
      </div>

      <template v-else>
        <!-- 渲染已知分类 -->
        <CategorySection v-for="cat in appStore.categories" :key="cat.id" :category-name="cat.name"
          :category-id="cat.id" :sites="sitesByCategory[cat.id]?.sites || []" :current-env-id="appStore.currentEnvId"
          :environments="appStore.environments" :categories="appStore.categories" @add-site="handleAddSite"
          @edit-site="handleEditSite" @delete-site="handleDeleteSite" @clone-site="handleCloneSite"
          @reorder-sites="handleReorderSites" @drop-cross-category="handleDropCrossCategory"
          @move-to-category="handleMoveToCategory" />

        <!-- 渲染未分类 -->
        <CategorySection v-if="sitesByCategory['__uncategorized__']?.sites.length" category-name="未分类"
          category-id="__uncategorized__" :sites="sitesByCategory['__uncategorized__'].sites"
          :current-env-id="appStore.currentEnvId" :environments="appStore.environments"
          :categories="appStore.categories" @add-site="handleAddSite" @edit-site="handleEditSite"
          @delete-site="handleDeleteSite" @clone-site="handleCloneSite" @reorder-sites="handleReorderSites"
          @drop-cross-category="handleDropCrossCategory" @move-to-category="handleMoveToCategory" />
      </template>
    </main>

    <!-- Toast 提示 -->
    <Toast />

    <!-- 网站模态框 -->
    <SiteModal v-model="showSiteModal" :site-id="editingSiteId" :pre-category-id="preCategoryId" :clone-data="cloneData"
      :categories="appStore.categories" :environments="appStore.environments" @saved="handleModalSaved" />

    <!-- 管理模态框 -->
    <ManageModal v-model="showManageModal" :categories="appStore.categories" :environments="appStore.environments" />

    <!-- 删除确认对话框 -->
    <ConfirmDialog
      v-model="showDeleteConfirm"
      title="删除确认"
      message="确定要删除此网站吗？此操作不可恢复。"
      type="danger"
      confirm-text="删除"
      @confirm="confirmDeleteSite"
    />
  </div>
</template>

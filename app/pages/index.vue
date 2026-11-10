<script setup lang="ts">
import { version } from '../../package.json'
import { DataService } from '~/services/dataService'
import AppHeader from '~/components/layout/AppHeader.vue'
import CategorySection from '~/components/site/CategorySection.vue'
import Toast from '~/components/common/Toast.vue'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'

const DRAG_SORT_STEP = 100

// 首页 - SSR 数据预加载
const appStore = useAppStore()
const { isAuthenticated, canDisplayData, ensureEditable } = useAuth()
const { showToast } = useToast()
const { theme, toggleTheme } = useTheme()
const { settings: siteSettings } = useSiteSettings()
const { t } = useI18n()

// /u/<username> 路由：切换到对应公开空间（客户端）
const route = useRoute()
watch(
  () => route.params.username,
  (username) => {
    if (username) {
      appStore.switchPublicUserByName(String(username))
    }
  }
)
onMounted(() => {
  const username = route.params.username
  if (username) {
    appStore.switchPublicUserByName(String(username))
  }
})

// 模态框状态
const showSiteModal = ref(false)
const showManageModal = ref(false)
const showBatchIconModal = ref(false)
const showDeleteConfirm = ref(false)
const showLogoutConfirm = ref(false)  // 退出登录确认对话框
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

// 服务端预加载数据（仅在已登录时执行）
if (import.meta.server) {
  // await appStore.loadData()
  console.log('[server] page index')
}

// 客户端 hydration
if (import.meta.client) {
  // 如果用户已登录且数据为空，加载数据
  if (appStore.currentUser && appStore.sites.length === 0) {
    console.log('[Auth] User is logged in. Loading data...')
    await appStore.loadData()
  } else {
    // 数据已从服务端预加载，确保环境ID已恢复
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
  // 如果 currentUser 为 null，等待 layout 中的 checkAuth 完成后会自动加载数据
}

// 页面标题
const pageTitle = computed(() => {
  const siteName = siteSettings.value.site_name || t('app.name')
  return `${siteName} - ${t('app.titleSuffix')}`
})

useHead({
  title: pageTitle,
  meta: [
    { name: 'description', content: t('app.description') }
  ]
})

// 搜索关键词
const searchKeyword = ref('')

// 按分类分组的网站（带搜索过滤）
const sitesByCategory = computed(() => {
  const grouped: Record<string, { name: string; sites: typeof appStore.sites }> = {}

  // 添加已知分类
  appStore.categories.forEach(cat => {
    grouped[cat.id] = { name: cat.name, sites: [] }
  })

  // 添加未分类
  grouped['__uncategorized__'] = { name: t('common.uncategorized'), sites: [] }

  // 分配网站到分类（带搜索过滤）
  appStore.sites.forEach(site => {
    // 如果有搜索关键词，进行过滤
    if (searchKeyword.value.trim()) {
      const keyword = searchKeyword.value.toLowerCase().trim()
      const matchName = site.name.toLowerCase().includes(keyword)
      const matchRemark = site.remark?.toLowerCase().includes(keyword) || false
      
      // 只搜索当前环境的 URL
      const currentEnvUrl = site.site_urls?.find(url => url.environment_id === appStore.currentEnvId)
      const matchUrl = currentEnvUrl?.url.toLowerCase().includes(keyword) || false
      
      // 如果都不匹配，跳过此站点
      if (!matchName && !matchRemark && !matchUrl) {
        return
      }
    }

    const catId = appStore.categories.some(c => c.id === site.category_id)
      ? site.category_id || '__uncategorized__'
      : '__uncategorized__'

    if (!grouped[catId]) {
      grouped[catId] = { name: t('common.unknownCategory'), sites: [] }
    }
    grouped[catId].sites.push(site)
  })

  return grouped
})

// 判断是否有搜索结果（用于显示空状态提示）
const hasSearchResults = computed(() => {
  if (!searchKeyword.value.trim()) return true
  const totalSites = Object.values(sitesByCategory.value).reduce((sum, cat) => sum + cat.sites.length, 0)
  return totalSites > 0
})

// 过滤后的分类列表（搜索或未登录时只显示有数据的分类）
const filteredCategories = computed(() => {
  if (!searchKeyword.value.trim() && isAuthenticated.value) {
    return appStore.categories
  }
  return appStore.categories.filter(cat => {
    const categoryData = sitesByCategory.value[cat.id]
    return categoryData && categoryData.sites.length > 0
  })
})

// 未分类数据（搜索或未登录时只显示有数据的）
const uncategorizedSites = computed(() => {
  const data = sitesByCategory.value['__uncategorized__']
  if (!searchKeyword.value.trim() && isAuthenticated.value) {
    return data?.sites || []
  }
  return (data && data.sites.length > 0) ? data.sites : []
})

// 是否显示未分类
const showUncategorized = computed(() => {
  if (!isAuthenticated.value) {
    return uncategorizedSites.value.length > 0
  }
  return uncategorizedSites.value?.length > 0 && !searchKeyword.value.trim()
})

// 处理环境切换
const handleEnvChange = (envId: string) => {
  appStore.setCurrentEnv(envId)
}

// 处理添加网站
const handleAddSite = (categoryId: string) => {
  if (!ensureEditable()) return
  editingSiteId.value = null
  preCategoryId.value = categoryId || null
  showSiteModal.value = true
}

// 处理编辑网站
const handleEditSite = (siteId: string) => {
  if (!ensureEditable()) return
  editingSiteId.value = siteId
  preCategoryId.value = null
  showSiteModal.value = true
}

// 处理删除网站
const handleDeleteSite = (siteId: string) => {
  if (!ensureEditable()) return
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
    showToast(t('common.deleted'))
  } catch (err: any) {
    showToast(err.message || t('common.deleteFailed'), true)
  } finally {
    showDeleteConfirm.value = false
    deletingSiteId.value = null
  }
}

// 处理克隆网站
const handleCloneSite = (site: typeof appStore.sites[0]) => {
  if (!ensureEditable()) return
  // 准备克隆数据
  cloneData.value = {
    name: `${site.name} (${t('home.cloneSuffix')})`,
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
  if (!ensureEditable()) {
    await appStore.refreshData()
    return
  }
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


    showToast(t('home.sortUpdated'))
  } catch (err: any) {
    showToast(err.message || t('common.sortFailed'), true)
  }
}

// 处理跨分类拖拽
const handleDropCrossCategory = async (
  draggedSiteId: string,
  sourceCategoryId: string | null,
  targetCategoryId: string,
  targetSiteId: string
) => {
  if (!ensureEditable()) {
    await appStore.refreshData()
    return
  }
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
    if (!activeSite) return;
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

    showToast(t('home.operationSuccess'))
  } catch (err: any) {
    console.error('跨分类拖拽失败:', err)
    showToast(err.message || t('home.operationFailed'), true)
  }
}

// 处理右键菜单移动到分类
const handleMoveToCategory = async (siteId: string, targetCategoryId: string | null) => {
  if (!ensureEditable()) return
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

    showToast(t('home.siteMoved'))
  } catch (err: any) {
    console.error('移动站点失败:', err)
    showToast(err.message || t('home.moveSiteFailed'), true)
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
}

// 任一模态框打开时隐藏浮动工具条
const toolbarHidden = computed(() =>
  showManageModal.value || showSiteModal.value || showBatchIconModal.value || showDeleteConfirm.value || showLogoutConfirm.value
)

// 退出登录
const handleLogout = async () => {
  try {
    await appStore.logout()
    showToast(t('home.logoutSuccess'))
    // 不需要刷新页面，状态已经清空
  } catch (err: any) {
    console.error('退出登录失败:', err)
    showToast(t('home.logoutFailed'), true)
  }
}

// 打开登录模态框
const handleOpenLogin = () => {
  // 示例：传递回调函数，在登录成功后执行
  appStore.openLoginModal(async (error) => {
    if (error) return
    console.log('✅ 登录成功！可以在此执行自定义逻辑')
    // 例如：显示欢迎消息、加载特定数据等
    showToast(t('home.welcomeBack', { name: appStore.currentUser?.username || t('home.guest') }))
  })
}

</script>

<template>
  <!-- 头部 -->
  <AppHeader @add-site="handleAddSite" @open-manage="handleOpenManage" @open-login="handleOpenLogin"
    @logout="handleLogout" />

  <!-- 搜索栏 -->
  <div v-if="appStore.currentUser" class="search-bar">
    <div class="search-input-wrapper">
      <Icon icon="mdi:magnify" :width="20" :height="20" class="search-icon" />
      <input 
        v-model="searchKeyword" 
        type="text" 
        :placeholder="t('home.searchPlaceholder')" 
        class="search-input"
      />
      <button 
        v-if="searchKeyword" 
        @click="searchKeyword = ''" 
        class="clear-search-btn"
        :title="t('home.clearSearch')"
      >
        <Icon icon="mdi:close-circle" :width="18" :height="18" />
      </button>
    </div>
    <button
      v-if="isAuthenticated"
      class="batch-icon-btn"
      :title="t('home.batchIcon')"
      @click="showBatchIconModal = true"
    >
      <Icon icon="mdi:image-multiple-outline" :width="20" :height="20" />
    </button>
  </div>

  <!-- 主体内容 -->
  <main id="app" class="main-content">
    <div v-if="appStore.isLoading" class="loading">
      {{ t('home.loading') }}
    </div>
    <template v-else-if="appStore.sites.length">
      <!-- 渲染已知分类（搜索时只显示有数据的分类） -->
      <CategorySection 
        v-for="cat in filteredCategories" 
        :key="cat.id" 
        :category-name="cat.name"
        :category-id="cat.id" 
        :sites="sitesByCategory[cat.id]?.sites || []" 
        :current-env-id="appStore.currentEnvId"
        :environments="appStore.environments" 
        :categories="appStore.categories"
        :is-searching="searchKeyword.trim().length > 0"
        @add-site="handleAddSite"
        @edit-site="handleEditSite" 
        @delete-site="handleDeleteSite" 
        @clone-site="handleCloneSite"
        @reorder-sites="handleReorderSites" 
        @drop-cross-category="handleDropCrossCategory"
        @move-to-category="handleMoveToCategory" />

      <!-- 渲染未分类（搜索时只显示有数据的分类） -->
      <CategorySection 
        v-if="showUncategorized && uncategorizedSites.length" 
        :category-name="t('common.uncategorized')"
        category-id="__uncategorized__" 
        :sites="uncategorizedSites"
        :current-env-id="appStore.currentEnvId" 
        :environments="appStore.environments"
        :categories="appStore.categories"
        :is-searching="searchKeyword.trim().length > 0"
        :hide-add-button="true"
        @add-site="handleAddSite" 
        @edit-site="handleEditSite"
        @delete-site="handleDeleteSite" 
        @clone-site="handleCloneSite" 
        @reorder-sites="handleReorderSites"
        @drop-cross-category="handleDropCrossCategory" 
        @move-to-category="handleMoveToCategory" />
      
      <!-- 搜索无结果提示 -->
      <div v-if="!hasSearchResults" class="empty">
        <p>{{ t('home.noResults') }}</p>
      </div>
    </template>
    <div v-else-if="!appStore.currentUser" class="empty">
      <p>{{ t('home.pleaseLogin') }}</p>
    </div>
    <div v-else-if="!appStore.sites.length" class="empty">
      <p v-if="isAuthenticated">{{ t('home.noData') }}</p>
      <p v-else>{{ t('home.noPublicData') }}</p>
    </div>
  </main>

  <!-- 页脚 -->
  <footer class="app-footer"> 
    <div class="footer-content">
      <span class="footer-brand">
        <Icon icon="mdi:book-open-page-variant-outline" :width="16" :height="16" />
        {{ t('app.name') }} {{ version }}
      </span>
      <span class="footer-separator">|</span>
      <div class="footer-links">
        <a href="https://github.com/cnwhy/yunji" target="_blank" rel="noopener noreferrer" class="footer-link" :title="t('app.githubRepoTitle')">
          <Icon icon="mdi:github" :width="18" :height="18" />
        </a>
        <span class="footer-separator">|</span>
        <span class="footer-link" :title="t('app.licenseTitle')">
          <Icon icon="mdi:scale-balance" :width="16" :height="16" />
        </span>
      </div>
    </div>
  </footer>

  <!-- Toast 提示 -->
  <Toast />

  <!-- 浮动快捷工具条 -->
  <FloatingToolbar v-if="!toolbarHidden" :searching="searchKeyword.trim().length > 0" />

  <!-- 网站模态框 -->
  <ModalSiteModal v-model="showSiteModal" :site-id="editingSiteId" :pre-category-id="preCategoryId" :clone-data="cloneData"
    :categories="appStore.categories" :environments="appStore.environments" @saved="handleModalSaved" />

  <!-- 管理模态框 -->
  <ModalManageModal v-model="showManageModal" :categories="appStore.categories" :environments="appStore.environments" />

  <!-- 批量检测图标模态框 -->
  <ModalBatchIconModal v-model="showBatchIconModal" />

  <!-- 删除确认对话框 -->
  <ConfirmDialog v-model="showDeleteConfirm" :title="t('common.deleteConfirmTitle')" :message="t('home.deleteConfirmMessage')" type="danger" :confirm-text="t('common.delete')"
    @confirm="confirmDeleteSite" />

  <!-- 退出登录确认对话框 -->
  <ConfirmDialog v-model="showLogoutConfirm" :title="t('common.logout')" :message="t('home.logoutConfirmMessage')" type="warning" :confirm-text="t('home.logoutConfirmButton')"
    @confirm="handleLogout" />
</template>

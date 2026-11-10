import { computed } from 'vue'
import type { Category } from '~/types/database'
import { useCategorySettingsBase } from '~/composables/useCategorySettings'

// 全部分类批量操作：标题栏可见性、视图模式。管理面板与浮动工具条共用，避免两套逻辑漂移。
export function useCategoryBatchActions(getCategories: () => Category[]) {
  const {
    readCategoryTitleVisible,
    writeCategoryTitleVisible,
    readCategoryViewMode,
    writeCategoryViewMode
  } = useCategorySettingsBase()

  const { showToast } = useToast()
  const { t } = useI18n()

  const categories = computed(() => getCategories())

  // 各分类设置一致时返回该值，否则为 null
  const allTitleVisible = computed<boolean | null>(() => {
    const cats = categories.value
    if (cats.length === 0) return null
    const first = readCategoryTitleVisible(cats[0]!.id)
    return cats.every(cat => readCategoryTitleVisible(cat.id) === first) ? first : null
  })

  const allViewMode = computed<'normal' | 'compact' | null>(() => {
    const cats = categories.value
    if (cats.length === 0) return null
    const first = readCategoryViewMode(cats[0]!.id)
    return cats.every(cat => readCategoryViewMode(cat.id) === first) ? first : null
  })

  function toggleAllTitles() {
    const cats = categories.value
    if (cats.length === 0) return
    const visible = allTitleVisible.value !== true
    cats.forEach(cat => writeCategoryTitleVisible(cat.id, visible))
    showToast(visible ? t('manage.allTitlesShown') : t('manage.allTitlesHidden'))
  }

  function toggleAllViewModes() {
    const cats = categories.value
    if (cats.length === 0) return
    const mode: 'normal' | 'compact' = allViewMode.value === 'compact' ? 'normal' : 'compact'
    cats.forEach(cat => writeCategoryViewMode(cat.id, mode))
    showToast(mode === 'compact' ? t('manage.allCompact') : t('manage.allNormal'))
  }

  return { allTitleVisible, allViewMode, toggleAllTitles, toggleAllViewModes }
}

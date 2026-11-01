/**
 * 分类设置管理 Composable
 * 统一管理每个分类的视图模式和标题栏可见性等设置
 * 所有分类的设置存储在同一个 localStorage key 中
 * 使用模块级 _version ref 驱动响应式更新
 */

import { ref } from 'vue'

interface CategorySetting {
    viewMode?: 'normal' | 'compact'
    titleVisible?: boolean
}

type CategorySettings = Record<string, CategorySetting>

const STORAGE_KEY = 'category-settings'
const SETTINGS: Ref<CategorySettings> = ref({})
let loaded = false

watch(() => SETTINGS.value, saveToStorage, { deep: true })
/**
 * 将设置保存到 localStorage
 */
function saveToStorage() {
    if (import.meta.client) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(SETTINGS.value))
        } catch {
            console.warn('[CategorySettings] localStorage 写入失败')
        }
    }
}

/**
 * 从 localStorage 加载设置
 */
function ensureLoaded() {
    if (loaded || !import.meta.client) return
    loaded = true
    loadFromStorage()
}

/**
 * 强制从 localStorage 重新加载（用于 onMounted 等场景）
 */
export function loadFromStorage() {
    if (!import.meta.client) return
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
            const parsed = JSON.parse(raw) as CategorySettings
            SETTINGS.value = { ...parsed }
        }
    } catch {
        console.warn('[CategorySettings] localStorage 解析失败，使用默认值')
    }
}



export function useCategorySettingsBase() {
    onMounted(() => {
        ensureLoaded()
    })


    function readCategoryTitleVisible(categoryId: string): boolean {
        return SETTINGS.value[categoryId]?.titleVisible ?? true
    }
    function writeCategoryTitleVisible(categoryId: string, visible: boolean) {
        if (!SETTINGS.value[categoryId]) {
            SETTINGS.value[categoryId] = {}
        }
        SETTINGS.value[categoryId].titleVisible = visible
    }
    function readCategoryViewMode(categoryId: string): 'normal' | 'compact' {
        return SETTINGS.value[categoryId]?.viewMode ?? 'normal'
    }
    function writeCategoryViewMode(categoryId: string, mode: 'normal' | 'compact') {
        if (!SETTINGS.value[categoryId]) {
            SETTINGS.value[categoryId] = {}
        }
        SETTINGS.value[categoryId].viewMode = mode
    }

    return {
        settings: SETTINGS,
        readCategoryTitleVisible,
        writeCategoryTitleVisible,
        readCategoryViewMode,
        writeCategoryViewMode
    }
}

export function useCategorySettings(categoryId: string) {
    // onMounted(() => {
    //     ensureLoaded()
    // })
    const { settings: allSettings } = useCategorySettingsBase()

    const setting = computed(() => {
        // console.log('[watch setting] 获取设置', settings, categoryId)
        return {
            ...(allSettings.value[categoryId] || {})
        }
    })

    /**
     * 获取指定分类的设置（通过 _version ref 追踪变化）
     */
    function getSetting<K extends keyof CategorySetting>(key: K, defaultValue: NonNullable<CategorySetting[K]>): NonNullable<CategorySetting[K]> {
        // 访问 _version 创建依赖，确保任何修改都会触发重新计算
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        const catSetting = allSettings.value[categoryId]
        if (catSetting && catSetting[key] !== undefined) {
            return catSetting[key] as NonNullable<CategorySetting[K]>
        }
        return defaultValue
    }

    /**
     * 更新指定分类的设置
     */
    function setSetting<K extends keyof CategorySetting>(key: K, value: CategorySetting[K]) {
        if (!allSettings.value[categoryId]) {
            allSettings.value[categoryId] = {}
        }
        (allSettings.value[categoryId] as any)[key] = value
    }

    return {
        setting,
        getSetting,
        setSetting,
        loadedData: loadFromStorage
    }
}
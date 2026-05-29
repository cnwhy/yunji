<script setup lang="ts">
import type { Category, Environment, User } from '~/types/database'
import { DataService } from '~/services/dataService'
import { UserService } from '~/services/userService'
import { AuthService } from '~/services/authService'
import ColorPicker from '~/components/common/ColorPicker.vue'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'
import Dialog from '~/components/common/Dialog.vue'
import ChangePasswordDialog from '~/components/common/ChangePasswordDialog.vue'

import draggable from 'vuedraggable'

// 预设颜色选项（鲜亮且对比明显的颜色）
const colorOptions = [
  { value: '#ef4444', name: '红色' },
  { value: '#f59e0b', name: '琥珀色' },
  { value: '#84cc16', name: '青柠绿' },
  { value: '#06b6d4', name: '青色' },
  { value: '#3b82f6', name: '蓝色' },
  { value: '#8b5cf6', name: '紫色' },
  { value: '#ec4899', name: '粉色' },
  { value: '#f97316', name: '橙色' }
]

const defColor : string = colorOptions[0]!.value;

const { readCategoryTitleVisible, writeCategoryTitleVisible } = useCategorySettingsBase()

const props = defineProps<{
  modelValue: boolean
  categories: Category[]
  environments: Environment[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const appStore = useAppStore()
const { showToast } = useToast()
const { runAutoLogin } = useAuth()

// 分类标题栏可见性状态
const categoryTitleVisibility = reactive<Record<string, boolean>>({})

// 初始化标题栏可见性状态
function initTitleVisibility() {
  props.categories.forEach(cat => {
    categoryTitleVisibility[cat.id] = readCategoryTitleVisible(cat.id)
  })
}

// 切换分类标题栏可见性
function toggleCategoryTitle(categoryId: string) {
  const newVal = !categoryTitleVisibility[categoryId]
  categoryTitleVisibility[categoryId] = newVal
  writeCategoryTitleVisible(categoryId, newVal)
  showToast(newVal ? '标题栏已显示' : '标题栏已隐藏')
}

// 备份和恢复功能
const backupFileInput = ref<HTMLInputElement | null>(null)
const showRestoreConfirm = ref(false)

// 触发文件选择
function triggerFileSelect() {
  backupFileInput.value?.click()
}

// 下载数据库备份
async function handleBackup() {
  try {
    // 直接使用 window.open 打开下载链接，避免 Chrome 安全策略
    const timestamp = Date.now()
    window.open(`/api/backup?t=${timestamp}`, '_blank')
    
    showToast('备份已开始下载')
  } catch (err: any) {
    showToast(err.message || '备份失败', true)
  }
}

// 恢复数据库
async function handleRestore(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  
  if (!file) return
  
  // 验证文件类型
  if (!file.name.endsWith('.db')) {
    showToast('请选择.db数据库文件', true)
    return
  }
  
  // 显示确认对话框
  pendingRestoreFile.value = file
  showRestoreConfirm.value = true
}

// 待恢复的文件
const pendingRestoreFile = ref<File | null>(null)

// 确认恢复
async function confirmRestore() {
  if (!pendingRestoreFile.value) return
  
  const file = pendingRestoreFile.value
  
  try {
    // 读取文件内容为 ArrayBuffer
    const arrayBuffer = await file.arrayBuffer()
    
    // 发送到服务器，直接发送 ArrayBuffer
    const response = await fetch('/api/restore', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream'
      },
      body: arrayBuffer
    })
    
    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || '恢复失败')
    }
    
    const result = await response.json()
    showToast(result.message || '恢复成功')
    
    // 清空文件输入
    if (backupFileInput.value) {
      backupFileInput.value.value = ''
    }
    
    // 延迟后刷新页面以重新加载数据库
    setTimeout(() => {
      window.location.reload()
    }, 1500)
  } catch (err: any) {
    showToast(err.message || '恢复失败', true)
  } finally {
    showRestoreConfirm.value = false
    pendingRestoreFile.value = null
  }
}

// 活动标签页
const activeTab = ref<'categories' | 'environments' | 'users' | 'backup'>('categories')

// 用户管理相关
const users = ref<User[]>([])
const showAddUserDialog = ref(false)
const showChangePasswordDialog = ref(false)
const selectedUserForPassword = ref<User | null>(null)
const newUserForm = ref({
  username: '',
  password: '',
  role: 'user' as 'admin' | 'user',
  is_public: false,
  is_default: false
})
const userLoading = ref(false)

// 加载用户列表
async function loadUsers() {
  try {
    const userService = new UserService()
    const res = await userService.getUsers()
    users.value = res.users || []
  } catch (err: any) {
    console.error('加载用户列表失败:', err)
  }
}

// 打开添加用户对话框
function openAddUserDialog() {
  newUserForm.value = {
    username: '',
    password: '',
    role: 'user',
    is_public: false,
    is_default: false
  }
  showAddUserDialog.value = true
}

// 创建用户
async function handleCreateUser() {
  if (!newUserForm.value.username.trim() || !newUserForm.value.password.trim()) {
    showToast('用户名和密码不能为空', true)
    return
  }

  userLoading.value = true
  try {
    const userService = new UserService()
    await userService.createUser(newUserForm.value)
    showToast('用户创建成功')
    showAddUserDialog.value = false
    await loadUsers()
  } catch (err: any) {
    showToast(err.data?.message || '创建用户失败', true)
  } finally {
    userLoading.value = false
  }
}

// 更新用户状态
async function handleUpdateUser(user: User, field: 'is_disabled' | 'is_public' | 'is_default', value: boolean) {
  try {
    const userService = new UserService()
    await userService.updateUser(user.id, { [field]: value ? 1 : 0 })
    
    // 如果设置为默认用户，需要重新加载以获取最新状态
    if (field === 'is_default' && value) {
      await loadUsers()
    } else {
      // 本地更新
      const targetUser = users.value.find(u => u.id === user.id)
      if (targetUser) {
        targetUser[field] = value ? 1 : 0
      }
    }
    
    showToast('更新成功')
  } catch (err: any) {
    showToast(err.data?.message || '更新失败', true)
  }
}

// 删除用户
async function handleDeleteUser(user: User) {
  if (!confirm(`确定要删除用户 "${user.username}" 吗？`)) {
    return
  }

  try {
    const userService = new UserService()
    await userService.deleteUser(user.id)
    showToast('用户已删除')
    await loadUsers()
  } catch (err: any) {
    showToast(err.data?.message || '删除失败', true)
  }
}

// 打开修改密码对话框
function openChangePasswordDialog(user: User) {
  selectedUserForPassword.value = user
  showChangePasswordDialog.value = true
}

// 修改密码成功回调
function handleChangePasswordSuccess() {
  showToast('密码修改成功')
}

// 修改密码后登出（如果是修改自己的密码）
function handlePasswordChangeLogout() {
  // 如果修改的是当前登录用户的密码，需要退出登录
  if (selectedUserForPassword.value?.id === appStore.currentUser?.id) {
    showToast('密码已修改，请重新登录', false, 3000)
    // 延迟一下再登出，让用户看到提示
    setTimeout(() => {
      const authService = new AuthService()
      authService.logout().then(() => {
        window.location.reload()
      })
    }, 1500)
  }
}

// 格式化创建时间
function formatCreateTime(dateStr?: string): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  
  // 小于 1 分钟
  if (diff < 60 * 1000) {
    return '刚刚'
  }
  // 小于 1 小时
  if (diff < 60 * 60 * 1000) {
    return `${Math.floor(diff / (60 * 1000))} 分钟前`
  }
  // 小于 24 小时
  if (diff < 24 * 60 * 60 * 1000) {
    return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`
  }
  // 小于 7 天
  if (diff < 7 * 24 * 60 * 60 * 1000) {
    return `${Math.floor(diff / (24 * 60 * 60 * 1000))} 天前`
  }
  
  // 超过 7 天，显示日期
  return date.toLocaleDateString('zh-CN')
}

// 监听模态框打开，加载用户列表
watch(() => props.modelValue, (newValue) => {
  if (newValue && appStore.currentUser?.role === 'admin') {
    loadUsers()
  }
})

// 新项目名称
const newItemName = ref('')
const newItemColor = ref(defColor) // 使用第一个预设颜色作为默认值

// 计算下一个应该使用的颜色（基于最后一个环境的颜色）
const getNextColor = () => {
  if (props.environments.length > 0) {
    const lastEnv = props.environments[props.environments.length - 1]
    if (lastEnv && lastEnv.color) {
      const lastIndex = colorOptions.findIndex(c => c.value === lastEnv.color)
      if (lastIndex !== -1) {
        const nextIndex = (lastIndex + 1) % colorOptions.length
        return colorOptions[nextIndex]?.value || defColor
      }
    }
  }
  return defColor
}

// 监听 environments 变化，更新默认颜色
watch(() => props.environments, () => {
  // 只在用户没有手动修改颜色时才自动更新
  if (newItemName.value === '') {
    newItemColor.value = getNextColor()
  }
}, { deep: true })

onMounted(() => {
  newItemColor.value = getNextColor()
})


// 编辑状态
const editingId = ref<string | null>(null)
const editingName = ref('')
const editingColor = ref('#6366f1')

// 使用本地响应式数据
const localCategories = ref<Category[]>([])
const localEnvironments = ref<Environment[]>([])

// 监听 props 变化，同步到本地数据
watch(() => props.categories, (newVal) => {
  localCategories.value = [...newVal]
  initTitleVisibility()
}, { immediate: true, deep: true })

watch(() => props.environments, (newVal) => {
  localEnvironments.value = [...newVal]
}, { immediate: true, deep: true })

// vuedraggable 拖拽结束处理 - 分类
async function onCategoryDragEnd() {
  try {
    const dataService = new DataService()
    await dataService.batchUpdateSortOrder('categories', localCategories.value)
    await appStore.refreshData()
    showToast('分类排序已更新')
  } catch (err: any) {
    showToast(err.message || '排序失败', true)
  }
}

// vuedraggable 拖拽结束处理 - 环境
async function onEnvDragEnd() {
  try {
    const dataService = new DataService()
    await dataService.batchUpdateSortOrder('environments', localEnvironments.value)
    await appStore.refreshData()
    showToast('环境排序已更新')
  } catch (err: any) {
    showToast(err.message || '排序失败', true)
  }
}

// 关闭模态框
function handleClose() {
  emit('update:modelValue', false)
  resetForm()
}

// 重置表单
function resetForm() {
  newItemName.value = ''
  newItemColor.value = getNextColor()
  editingId.value = null
  editingName.value = ''
  editingColor.value = defColor
}

// ESC 键关闭由 Reka UI Dialog 组件内部处理（仅关闭最顶层对话框）

// 添加新项目
async function handleAddItem() {
  if (!newItemName.value.trim()) {
    showToast('请输入名称', true)
    return
  }

  try {
    const dataService = new DataService()
    const type = activeTab.value === 'categories' ? 'category' : 'env'
    
    // 计算排序值：找到当前最大的 sort_order，然后加 100
    const list = activeTab.value === 'categories' ? props.categories : props.environments
    const maxSortOrder = list.length > 0 
      ? Math.max(...list.map(item => item.sort_order))
      : 0
    const sortOrder = maxSortOrder + 100
    
    // 如果是环境，传递颜色参数
    if (type === 'env') {
      await dataService.createItem('env', newItemName.value, sortOrder, newItemColor.value)
    } else {
      await dataService.createItem('category', newItemName.value, sortOrder)
    }
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已添加')
    newItemName.value = ''
    newItemColor.value = getNextColor()
  } catch (err: any) {
    showToast(err.message || '添加失败', true)
  }
}

// 开始重命名
function startRename(id: string, currentName: string, currentColor?: string) {
  editingId.value = id
  editingName.value = currentName
  // 如果颜色在预设选项中则使用，否则使用第一个预设颜色
  const foundColor = colorOptions.find(c => c.value === currentColor)
  editingColor.value = foundColor ? foundColor.value : defColor
}

// 保存重命名
async function saveRename(id: string) {
  if (!editingName.value.trim()) {
    showToast('名称不能为空', true)
    return
  }

  try {
    const dataService = new DataService()
    const type = activeTab.value === 'categories' ? 'category' : 'env'
    
    // 如果是环境，同时更新颜色
    if (type === 'env') {
      await dataService.updateEnvironment(id, editingName.value, editingColor.value)
    } else {
      await dataService.renameItem(type, id, editingName.value)
    }
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已更新')
    editingId.value = null
    editingName.value = ''
    editingColor.value = defColor
  } catch (err: any) {
    showToast(err.message || '更新失败', true)
  }
}

// 取消重命名
function cancelRename() {
  editingId.value = null
  editingName.value = ''
}

// 删除项目
const deletingItem = ref<{ type: 'category' | 'env'; id: string; name: string } | null>(null)
const showDeleteConfirm = ref(false)

// 删除确认消息
const deleteConfirmMessage = computed(() => {
  return deletingItem.value ? `确定要删除"${deletingItem.value.name}"吗？此操作不可恢复。` : ''
})

async function handleDeleteItem(type: 'category' | 'env', id: string, name: string) {
  deletingItem.value = { type, id, name }
  showDeleteConfirm.value = true
}

// 确认删除
async function confirmDeleteItem() {
  if (!deletingItem.value) return

  const { type, id, name } = deletingItem.value

  try {
    const dataService = new DataService()
    await dataService.deleteItem(type, id)
    
    // 刷新数据
    await appStore.refreshData()
    
    showToast('已删除')
  } catch (err: any) {
    showToast(err.message || '删除失败', true)
  } finally {
    showDeleteConfirm.value = false
    deletingItem.value = null
  }
}


</script>

<template>
  <Dialog 
    :model-value="modelValue" 
    @update:model-value="emit('update:modelValue', $event)"
    title="设置"
    :max-width="'600px'"
    :scrollable="true"
    class="manage-modal"
  >
    <!-- 标签页导航 -->
    <div class="tabs-nav">
      <button
        class="tab-btn"
        :class="{ active: activeTab === 'categories' }"
        @click="activeTab = 'categories'"
      >
        <Icon icon="mdi:folder-outline" :width="18" :height="18" />
        <span>分类</span>
        <span class="tab-badge">{{ categories.length }}</span>
      </button>
      <button
        class="tab-btn"
        :class="{ active: activeTab === 'environments' }"
        @click="activeTab = 'environments'"
      >
        <Icon icon="mdi:server-outline" :width="18" :height="18" />
        <span>环境</span>
        <span class="tab-badge">{{ environments.length }}</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'backup' }"
        @click="activeTab = 'backup'"
      >
        <Icon icon="mdi:database-outline" :width="18" :height="18" />
        <span>备份恢复</span>
      </button>
      <button
        v-if="appStore.currentUser?.role === 'admin'"
        class="tab-btn"
        :class="{ active: activeTab === 'users' }"
        @click="activeTab = 'users'"
      >
        <Icon icon="mdi:account-group-outline" :width="18" :height="18" />
        <span>用户管理</span>
        <span class="tab-badge">{{ users.length }}</span>
      </button>
    </div>

    <!-- 标签内容区域 -->
    <div class="tab-content">
      <!-- 分类列表 -->
      <template v-if="activeTab === 'categories'">
        <draggable
          v-model="localCategories"
          item-key="id"
          class="manage-list"
          @end="onCategoryDragEnd"
          :animation="200"
          handle=".draggable"
        >
          <template #item="{ element: cat, index }">
            <div 
              class="manage-item draggable"
            >
              <template v-if="editingId === cat.id">
                <div style="display: flex; gap: 8px; align-items: center; flex: 1;">
                  <input 
                    v-model="editingName" 
                    class="item-input" 
                    type="text"
                    @keyup.enter="saveRename(cat.id)"
                    @keyup.escape="cancelRename"
                    autofocus
                  >
                </div>
                <div class="item-actions" style="opacity: 1;">
                  <button class="action-btn" @click="saveRename(cat.id)" title="保存"><Icon icon="mdi:check" :width="16" :height="16" /></button>
                  <button class="action-btn" @click="cancelRename" title="取消"><Icon icon="mdi:close" :width="16" :height="16" /></button>
                </div>
              </template>
              <template v-else>
                <div class="item-name">
                  <span>{{ cat.name }}</span>
                </div>
                <div class="item-actions">
                  <button 
                    class="action-btn" 
                    @click="toggleCategoryTitle(cat.id)" 
                    :title="categoryTitleVisibility[cat.id] ? '点击隐藏标题栏' : '点击显示标题栏'"
                    :class="{ 'title-visible-active': categoryTitleVisibility[cat.id] }"
                  >
                    <Icon :icon="categoryTitleVisibility[cat.id] ? 'mdi:eye' : 'mdi:eye-off'" :width="16" :height="16" />
                  </button>
                  <button class="action-btn" @click="startRename(cat.id, cat.name)" title="重命名"><Icon icon="mdi:pencil" :width="16" :height="16" /></button>
                  <button class="action-btn del" @click="handleDeleteItem('category', cat.id, cat.name)" title="删除"><Icon icon="mdi:close" :width="16" :height="16" /></button>
                </div>
              </template>
            </div>
          </template>
        </draggable>
      </template>

      <!-- 环境列表 -->
      <template v-else-if="activeTab === 'environments'">
        <draggable
          v-model="localEnvironments"
          item-key="id"
          class="manage-list"
          @end="onEnvDragEnd"
          :animation="200"
          handle=".draggable"
        >
          <template #item="{ element: env, index }">
            <div 
              class="manage-item draggable"
            >
              <template v-if="editingId === env.id">
                <div style="display: flex; gap: 8px; align-items: center; flex: 1; min-height: 32px;">
                  <!-- 颜色选择（放在左边） -->
                  <ColorPicker 
                    v-model="editingColor"
                    :color-options="colorOptions"
                    style="--color-picker-size: 30px"
                  />
                  
                  <input 
                    v-model="editingName" 
                    class="item-input" 
                    type="text"
                    @keyup.enter="saveRename(env.id)"
                    @keyup.escape="cancelRename"
                    autofocus
                    style="flex: 1;"
                  >
                </div>
                <div class="item-actions" style="opacity: 1;">
                  <button class="action-btn" @click="saveRename(env.id)" title="保存"><Icon icon="mdi:check" :width="16" :height="16" /></button>
                  <button class="action-btn" @click="cancelRename" title="取消"><Icon icon="mdi:close" :width="16" :height="16" /></button>
                </div>
              </template>
              <template v-else>
                <div class="item-name">
                  <span :style="{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: env.color, marginRight: '8px' }"></span>
                  {{ env.name }}
                </div>
                <div class="item-actions">
                  <button class="action-btn" @click="startRename(env.id, env.name, env.color)" title="重命名"><Icon icon="mdi:pencil" :width="16" :height="16" /></button>
                  <button class="action-btn del" @click="handleDeleteItem('env', env.id, env.name)" title="删除"><Icon icon="mdi:close" :width="16" :height="16" /></button>
                </div>
              </template>
            </div>
          </template>
        </draggable>
      </template>

      <!-- 添加新项目 -->
      <div v-if="activeTab === 'categories' || activeTab === 'environments'" class="add-item-section">
        <div class="section-header">
          <Icon icon="mdi:plus-circle-outline" :width="18" :height="18" />
          <span>添加新{{ activeTab === 'categories' ? '分类' : '环境' }}</span>
        </div>
        <div class="add-item-form">
          <!-- 环境颜色选择 -->
          <ColorPicker 
            v-if="activeTab === 'environments'"
            v-model="newItemColor"
            :color-options="colorOptions"
          />
          
          <input 
            v-model="newItemName" 
            type="text" 
            :placeholder="`输入${activeTab === 'categories' ? '分类' : '环境'}名称`"
            @keyup.enter="handleAddItem"
            class="item-input-field"
          >
          <button class="btn btn-primary add-btn" @click="handleAddItem">
            <Icon icon="mdi:plus" :width="18" :height="18" />
            <span>添加</span>
          </button>
        </div>
        <div class="form-hint">
          <Icon icon="mdi:lightbulb-outline" :width="14" :height="14" />
          <span>提示：拖动项目可以调整顺序</span>
        </div>
      </div>

      <!-- 备份与恢复 -->
      <template v-if="activeTab === 'backup'">
        <div class="backup-section">
          <div class="backup-card">
            <div class="card-header">
              <Icon icon="mdi:download-outline" :width="20" :height="20" />
              <div class="header-text">
                <h4>备份数据</h4>
                <p>下载当前数据库文件，用于备份或迁移数据</p>
              </div>
            </div>
            <button class="btn btn-primary backup-btn" @click="handleBackup">
              <Icon icon="mdi:download" :width="18" :height="18" />
              <span>下载备份</span>
            </button>
          </div>

          <div class="backup-card restore-card">
            <div class="card-header">
              <Icon icon="mdi:upload-outline" :width="20" :height="20" />
              <div class="header-text">
                <h4>恢复数据</h4>
                <p>上传之前备份的数据库文件，将覆盖当前所有数据</p>
              </div>
            </div>
            <button class="btn restore-btn" @click="triggerFileSelect">
              <Icon icon="mdi:upload" :width="18" :height="18" />
              <span>选择文件</span>
            </button>
            <input 
              ref="backupFileInput"
              type="file" 
              accept=".db" 
              class="file-input-hidden"
              @change="handleRestore"
            />
            <div class="warning-tip">
              <Icon icon="mdi:alert-outline" :width="16" :height="16" />
              <span>警告：恢复操作将永久覆盖当前数据，请谨慎操作！</span>
            </div>
          </div>
        </div>
      </template>

      <!-- 用户管理 -->
      <template v-else-if="activeTab === 'users'">
        <div class="user-management">
          <button class="btn btn-primary add-user-btn" @click="openAddUserDialog">
            <Icon icon="mdi:account-plus" :width="18" :height="18" />
            <span>添加用户</span>
          </button>

          <div class="user-table-container">
            <table class="user-table">
              <thead>
                <tr>
                  <th>用户名</th>
                  <th>角色</th>
                  <th>状态</th>
                  <th>创建时间</th>
                  <th style="width: 200px;">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in users" :key="user.id">
                  <td>
                    <div class="user-cell">
                      <span class="user-name">{{ user.username }}</span>
                      <span v-if="user.is_default === 1" class="badge default-badge">默认</span>
                    </div>
                  </td>
                  <td>
                    <span class="user-role" :class="user.role">
                      {{ user.role === 'admin' ? '管理员' : '普通用户' }}
                    </span>
                  </td>
                  <td>
                    <div class="status-badges">
                      <span v-if="user.is_disabled === 1" class="badge disabled-badge">已禁用</span>
                      <span v-if="user.is_public === 1" class="badge public-badge">公开</span>
                      <span v-if="user.is_disabled === 0 && user.is_public === 0" class="text-muted">私有</span>
                    </div>
                  </td>
                  <td>
                    <span class="create-time">{{ formatCreateTime(user.created_at) }}</span>
                  </td>
                  <td>
                    <div class="action-buttons">
                      <button
                        class="action-btn-sm"
                        :class="{ active: user.is_disabled === 1 }"
                        @click="handleUpdateUser(user, 'is_disabled', user.is_disabled === 0)"
                        :title="user.is_disabled === 1 ? '启用' : '禁用'"
                      >
                        <Icon :icon="user.is_disabled === 1 ? 'mdi:check-circle' : 'mdi:block-helper'" :width="16" :height="16" />
                      </button>
                      
                      <button
                        class="action-btn-sm"
                        :class="{ active: user.is_public === 1 }"
                        @click="handleUpdateUser(user, 'is_public', user.is_public === 0)"
                        :title="user.is_public === 1 ? '设为私有' : '设为公开'"
                      >
                        <Icon :icon="user.is_public === 1 ? 'mdi:eye' : 'mdi:eye-off'" :width="16" :height="16" />
                      </button>
                      
                      <button
                        class="action-btn-sm"
                        :class="{ active: user.is_default === 1 }"
                        @click="handleUpdateUser(user, 'is_default', user.is_default === 0)"
                        :title="user.is_default === 1 ? '取消默认' : '设为默认'"
                      >
                        <Icon :icon="user.is_default === 1 ? 'mdi:star' : 'mdi:star-outline'" :width="16" :height="16" />
                      </button>
                      
                      <button
                        class="action-btn-sm"
                        @click="openChangePasswordDialog(user)"
                        title="修改密码"
                      >
                        <Icon icon="mdi:key-change" :width="16" :height="16" />
                      </button>
                      
                      <button
                        v-if="user.id !== appStore.currentUser?.id"
                        class="action-btn-sm danger"
                        @click="handleDeleteUser(user)"
                        title="删除用户"
                      >
                        <Icon icon="mdi:delete" :width="16" :height="16" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div v-if="users.length === 0" class="empty-state">
              <p>暂无用户</p>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- <template #footer>
      <div class="modal-actions footer-actions">
        <button class="btn btn-primary complete-btn" @click="handleClose">
          <Icon icon="mdi:check-circle-outline" :width="18" :height="18" />
          <span>完成</span>
        </button>
      </div>
    </template> -->
  </Dialog>

  <!-- 恢复确认对话框 -->
  <ConfirmDialog
    v-model="showRestoreConfirm"
    title="恢复数据库"
    message="恢复数据库将覆盖当前所有数据，确定继续吗？"
    type="warning"
    confirm-text="恢复"
    @confirm="confirmRestore"
  />

  <!-- 删除确认对话框 -->
  <ConfirmDialog
    v-model="showDeleteConfirm"
    title="删除确认"
    :message="deleteConfirmMessage"
    type="danger"
    confirm-text="删除"
    @confirm="confirmDeleteItem"
  />

  <!-- 添加用户对话框 -->
  <Dialog
    :model-value="showAddUserDialog"
    @update:model-value="showAddUserDialog = $event"
    title="添加用户"
    :max-width="'450px'"
  >
    <div class="form-content">
      <div class="form-row">
        <label>
          <Icon icon="mdi:account-outline" :width="16" :height="16" />
          <span>用户名</span>
        </label>
        <input
          v-model="newUserForm.username"
          type="text"
          placeholder="请输入用户名"
          autocomplete="username"
        />
      </div>

      <div class="form-row">
        <label>
          <Icon icon="mdi:key-outline" :width="16" :height="16" />
          <span>密码</span>
        </label>
        <input
          v-model="newUserForm.password"
          type="password"
          placeholder="请输入密码"
          autocomplete="new-password"
        />
      </div>

      <div class="form-row">
        <label>
          <Icon icon="mdi:shield-account-outline" :width="16" :height="16" />
          <span>角色</span>
        </label>
        <select v-model="newUserForm.role">
          <option value="user">普通用户</option>
          <option value="admin">管理员</option>
        </select>
      </div>

      <div class="form-row checkbox-row">
        <label>
          <input
            type="checkbox"
            v-model="newUserForm.is_public"
          />
          <Icon icon="mdi:eye-outline" :width="16" :height="16" />
          <span>公开账户</span>
        </label>
      </div>

      <div class="form-row checkbox-row">
        <label>
          <input
            type="checkbox"
            v-model="newUserForm.is_default"
          />
          <Icon icon="mdi:star-outline" :width="16" :height="16" />
          <span>设为默认用户</span>
        </label>
      </div>
    </div>

    <template #footer>
      <div class="modal-actions">
        <button class="btn" @click="showAddUserDialog = false">
          <Icon icon="mdi:close" :width="16" :height="16" />
          <span>取消</span>
        </button>
        <button 
          class="btn btn-primary" 
          @click="handleCreateUser"
          :disabled="userLoading"
        >
          <Icon v-if="userLoading" icon="mdi:loading" :width="16" :height="16" class="rotating" />
          <Icon v-else icon="mdi:check" :width="16" :height="16" />
          <span>{{ userLoading ? '创建中...' : '创建' }}</span>
        </button>
      </div>
    </template>
  </Dialog>

  <!-- 修改密码对话框 -->
  <ChangePasswordDialog
    v-model="showChangePasswordDialog"
    :user-id="selectedUserForPassword?.id"
    :username="selectedUserForPassword?.username"
    :is-admin="appStore.currentUser?.role === 'admin'"
    @success="handleChangePasswordSuccess"
    @logout="handlePasswordChangeLogout"
  />
</template>

<style lang="scss">
    .dialog-content.manage-modal {
      max-height: 95vh;
      .dialog-body {
        display: flex;
        flex-direction: column;
      }
    }
</style>
<style scoped lang="scss">
/* 标签页导航 */
.tabs-nav {
  display: flex;
  gap: 8px;
  padding-bottom: 16px;
  border-bottom: 2px solid var(--border);
  overflow-x: auto;
  flex: 0 0 58px;
  /* 隐藏滚动条但保持功能 */
  &::-webkit-scrollbar {
    height: 0;
  }
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  flex-shrink: 0;
  
  &:hover {
    background: var(--hover-bg);
    color: var(--text);
  }
  
  &.active {
    background: var(--primary);
    color: #fff;
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  }
  
  span {
    line-height: 1;
  }
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 12px;
  font-weight: 600;
  
  .tab-btn:not(.active) & {
    background: var(--bg-card);
    color: var(--text-secondary);
  }
}

/* 标签内容区域 */
.tab-content {
  /* min-height: 200px; */
  /* max-height: 400px; */
  padding: 15px 0 0;
  /* overflow-y: auto; */
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 添加项目区域 */
.add-item-section {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 2px solid var(--border);
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.add-item-form {
  display: flex;
  gap: 8px;
  align-items: center;
}

.item-input-field {
  flex: 1;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-input);
  color: var(--text);
  font-size: 14px;
  transition: all 0.2s;
  
  &:focus {
    outline: none;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
  }
}

.add-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
}

.form-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  font-size: 13px;
  color: var(--text-light);
}

/* 备份区域 */
.backup-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.backup-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
  transition: all 0.2s;
  
  &:hover {
    border-color: var(--primary);
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.1);
  }
}

.card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
  
  svg {
    color: var(--primary);
    flex-shrink: 0;
    margin-top: 2px;
  }
}

.header-text {
  flex: 1;
  
  h4 {
    margin: 0 0 4px 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }
  
  p {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
  }
}

.backup-btn,
.restore-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  justify-content: center;
  padding: 12px;
}

.restore-card {
  position: relative;
}

.file-input-hidden {
  display: none;
}

.warning-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  font-size: 13px;
  color: var(--warning);
  line-height: 1.5;
  
  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
}

/* 用户管理 */
.user-management {
  .add-user-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    margin-bottom: 16px;
    justify-content: center;
    padding: 12px;
  }
  .user-table-container {
    overflow-x: auto;
    border-radius: 8px;
    border: 1px solid var(--border);
  }

  .user-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;

    thead {
      tr {
        background: linear-gradient(to bottom, var(--bg-input), rgba(59, 130, 246, 0.05));
        border-bottom: 2px solid var(--border);
      }

      th {
        padding: 12px;
        text-align: left;
        font-weight: 600;
        color: var(--text);
        white-space: nowrap;
      }
    }

    tbody {
      tr {
        border-bottom: 1px solid var(--border);
        transition: background 0.2s;

        &:hover {
          background: rgba(59, 130, 246, 0.05);
        }

        &:last-child {
          border-bottom: none;
        }
      }

      td {
        padding: 12px;
        vertical-align: middle;
      }
    }
  }

  .user-cell {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .user-name {
    font-weight: 600;
  }

  .user-role {
    font-size: 12px;
    padding: 2px 8px;
    border-radius: 12px;
    background: var(--bg-card);
    color: var(--text-secondary);
    white-space: nowrap;

    &.admin {
      background: rgba(59, 130, 246, 0.15);
      color: var(--primary);
    }
  }

  .status-badges {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .badge {
    font-size: 11px;
    padding: 2px 6px;
    border-radius: 10px;
    font-weight: 500;
    white-space: nowrap;

    &.default-badge {
      background: rgba(16, 185, 129, 0.15);
      color: #10b981;
    }

    &.public-badge {
      background: rgba(245, 158, 11, 0.15);
      color: #f59e0b;
    }

    &.disabled-badge {
      background: rgba(239, 68, 68, 0.15);
      color: #ef4444;
    }
  }

  .text-muted {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .create-time {
    font-size: 13px;
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .action-buttons {
    display: flex;
    gap: 6px;
    justify-content: flex-start;
  }

  .action-btn-sm {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      color: var(--primary);
      background: rgba(59, 130, 246, 0.1);
    }

    &.active {
      color: var(--primary);
      background: rgba(59, 130, 246, 0.15);
    }

    &.danger {
      &:hover {
        color: #ef4444;
        background: rgba(239, 68, 68, 0.1);
      }
    }
  }

  .empty-state {
    text-align: center;
    padding: 40px 20px;
    color: var(--text-secondary);

    p {
      margin: 0;
      font-size: 14px;
    }
  }
}

/* vuedraggable 拖拽样式 */
/* .draggable 和 .dragging 的样式已在全局 main.scss 中定义 */

/* 拖拽列表容器 */
.manage-list {
  /* 确保拖拽正常工作 */
  min-height: 50px;
  --color-picker-size: 30px;
  flex: 1 1 auto;
  overflow: auto;
}

/* :deep(.dialog-body){
  display: flex;
  flex-direction: column;
}

:deep(.dialog-content){
  max-height: 95vh;
} */
/* 优化管理列表项 */
:deep(.manage-item) {
  transition: all 0.2s;
  min-height: 50px; /* 固定最小高度，防止跳动 */
  padding: 0 12px;
  
  &:hover {
    border-color: var(--primary);
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.1);
  }
  
  .item-name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 24px; /* 确保名称区域有固定高度 */
  }
  
  .item-input {
    flex: 1;
    padding: 6px 10px;
    font-size: 0.95rem;
    border: 1px solid var(--primary);
    border-radius: 6px;
    background: var(--bg-card);
    color: var(--text);
    min-height: 32px; /* 固定输入框高度 */
    box-sizing: border-box;
  }
  
  .item-actions {
    display: flex;
    gap: 6px;
    opacity: 1;
    transition: 0.2s;
    flex-shrink: 0; /* 防止按钮被压缩 */
    min-width: 96px; /* 预留按钮空间（增加一个图标按钮） */
    justify-content: flex-end;
  }
  
  .action-btn {
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    border: none;
    cursor: pointer;
    background: transparent;
    color: var(--text-light);
    transition: all 0.2s;
    flex-shrink: 0;
    
    &:hover {
      background: var(--hover-bg);
      color: var(--text);
    }
    
    &.del:hover {
      background: rgba(239, 68, 68, 0.1);
      color: var(--danger);
    }
    
    &.title-visible-active {
      color: var(--primary);
    }
    
    &.title-visible-active:hover {
      background: rgba(59, 130, 246, 0.1);
      color: var(--primary);
    }
  }
}

/* 表单内容 */
.form-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-row {
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
  }

  input[type="text"],
  input[type="password"],
  select {
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg-input);
    color: var(--text);
    font-size: 14px;
    transition: all 0.2s;

    &:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
    }
  }

  &.checkbox-row {
    label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: normal;

      input[type="checkbox"] {
        width: 16px;
        height: 16px;
        cursor: pointer;
      }
      
      svg {
        color: var(--text-secondary);
      }
    }
  }
}

/* 旋转动画 */
.rotating {
  animation: rotate 1s linear infinite;
}

@keyframes rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .tabs-nav {
    gap: 6px;
    padding-bottom: 12px;
  }
  
  .tab-btn {
    padding: 8px 12px;
    font-size: 13px;
    
    svg {
      width: 16px;
      height: 16px;
    }
  }
  
  .tab-badge {
    min-width: 18px;
    height: 18px;
    font-size: 11px;
  }
  
  /* .tab-content {
    max-height: 350px;
  } */
  
  .add-item-form {
    flex-wrap: wrap;
  }
  
  .item-input-field {
    min-width: 100%;
    order: 3;
  }
  
  .backup-card {
    padding: 16px;
  }
  
  .card-header {
    gap: 10px;
  }
  
  .header-text h4 {
    font-size: 14px;
  }
  
  .header-text p {
    font-size: 12px;
  }
  
  .user-table {
    font-size: 13px;
  }
  
  .user-table th,
  .user-table td {
    padding: 10px 8px;
  }
  
  .action-buttons {
    gap: 4px;
  }
  
  .action-btn-sm {
    width: 26px;
    height: 26px;
  }
}

/* 小屏幕优化 */
@media (max-width: 480px) {
  .tab-btn span:not(.tab-badge) {
    display: none;
  }
  
  .tab-btn {
    padding: 8px 10px;
  }
  
  .section-header {
    font-size: 13px;
  }
}

/* 底部操作按钮 */
.footer-actions {
  display: flex;
  justify-content: flex-end;
}

.complete-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  font-weight: 600;
}
</style>

<script setup lang="ts">
import type { User } from '~/types/database'
import { UserService } from '~/services/userService'
import { AuthService } from '~/services/authService'
import Dialog from '~/components/common/Dialog.vue'
import ChangePasswordDialog from '~/components/common/ChangePasswordDialog.vue'

const appStore = useAppStore()
const { showToast } = useToast()
const { t, formatRelativeTime } = useI18n()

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

// 编辑用户相关
const showEditUserDialog = ref(false)
const editingUser = ref<User | null>(null)
const editUserForm = ref({
  username: '',
  role: 'user' as 'admin' | 'user',
  is_public: false,
  is_default: false
})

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

// 打开编辑用户对话框
function openEditUserDialog(user: User) {
  editingUser.value = user
  editUserForm.value = {
    username: user.username,
    role: user.role,
    is_public: user.is_public === 1,
    is_default: user.is_default === 1
  }
  showEditUserDialog.value = true
}

// 创建用户
async function handleCreateUser() {
  if (!newUserForm.value.username.trim() || !newUserForm.value.password.trim()) {
    showToast(t('manageUsers.idPwdRequired'), true)
    return
  }

  userLoading.value = true
  try {
    const userService = new UserService()
    await userService.createUser(newUserForm.value)
    showToast(t('manageUsers.spaceCreated'))
    showAddUserDialog.value = false
    await loadUsers()
  } catch (err: any) {
    showToast(err.data?.message || t('manageUsers.createFailed'), true)
  } finally {
    userLoading.value = false
  }
}

// 保存编辑用户
async function handleSaveEditUser() {
  if (!editUserForm.value.username.trim()) {
    showToast(t('manageUsers.idRequired'), true)
    return
  }

  const targetId = editingUser.value?.id
  if (!targetId) return

  const isSelf = targetId === appStore.currentUser?.id
  const usernameChanged = editUserForm.value.username.trim() !== editingUser.value?.username
  const roleChanged = editUserForm.value.role !== editingUser.value?.role

  userLoading.value = true
  try {
    const userService = new UserService()
    await userService.updateUser(targetId, {
      username: editUserForm.value.username.trim(),
      role: editUserForm.value.role,
      is_public: editUserForm.value.is_public ? 1 : 0,
      is_default: editUserForm.value.is_default ? 1 : 0
    })
    showEditUserDialog.value = false

    // 修改的是当前登录用户（用户名或角色被修改），会话已失效，需重新登录
    if (isSelf && (usernameChanged || roleChanged)) {
      showToast(t('manageUsers.selfInfoChanged'), false, 3000)
      setTimeout(() => {
        const authService = new AuthService()
        authService.logout().then(() => {
          window.location.reload()
        })
      }, 1500)
      return
    }

    showToast(t('manageUsers.spaceUpdated'))
    await loadUsers()
  } catch (err: any) {
    showToast(err.data?.message || t('manageUsers.updateFailed'), true)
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

    showToast(t('manageUsers.updateSuccess'))
  } catch (err: any) {
    showToast(err.data?.message || t('manageUsers.updateFailed'), true)
  }
}

// 删除用户
async function handleDeleteUser(user: User) {
  if (!confirm(t('manageUsers.deleteConfirm', { name: user.username }))) {
    return
  }

  try {
    const userService = new UserService()
    await userService.deleteUser(user.id)
    showToast(t('manageUsers.spaceDeleted'))
    await loadUsers()
  } catch (err: any) {
    showToast(err.data?.message || t('manageUsers.deleteFailed'), true)
  }
}

// 打开修改密码对话框
function openChangePasswordDialog(user: User) {
  selectedUserForPassword.value = user
  showChangePasswordDialog.value = true
}

// 修改密码成功回调
function handleChangePasswordSuccess() {
  showToast(t('manageUsers.passwordChanged'))
}

// 修改密码后登出（如果是修改自己的密码）
function handlePasswordChangeLogout() {
  if (selectedUserForPassword.value?.id === appStore.currentUser?.id) {
    showToast(t('manageUsers.passwordChangedRelogin'), false, 3000)
    setTimeout(() => {
      const authService = new AuthService()
      authService.logout().then(() => {
        window.location.reload()
      })
    }, 1500)
  }
}

// 格式化创建时间（按当前语言）
function formatCreateTime(dateStr?: string): string {
  return formatRelativeTime(dateStr)
}

// 监听显示，加载用户列表
onMounted(() => {
  if (appStore.currentUser?.role === 'admin') {
    loadUsers()
  }
})
</script>

<template>
  <div class="user-management">
    <button class="btn btn-primary add-user-btn" @click="openAddUserDialog">
      <Icon icon="mdi:account-plus" :width="18" :height="18" />
      <span>{{ t('manageUsers.addSpace') }}</span>
    </button>

    <div class="user-table-container">
      <table class="user-table">
        <thead>
          <tr>
            <th>{{ t('manageUsers.thSpaceId') }}</th>
            <th>{{ t('manageUsers.thSpaceType') }}</th>
            <th>{{ t('manageUsers.thStatus') }}</th>
            <th>{{ t('manageUsers.thCreatedAt') }}</th>
            <th style="width: 230px;">{{ t('manageUsers.thActions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in users" :key="user.id">
            <td>
              <div class="user-cell">
                <span class="user-name">{{ user.username }}</span>
                <span v-if="user.is_default === 1" class="badge default-badge">{{ t('manageUsers.badgeDefault') }}</span>
              </div>
            </td>
            <td>
              <span class="user-role" :class="user.role">
                {{ user.role === 'admin' ? t('manageUsers.roleAdmin') : t('manageUsers.roleUser') }}
              </span>
            </td>
            <td>
              <div class="status-badges">
                <span v-if="user.is_disabled === 1" class="badge disabled-badge">{{ t('manageUsers.badgeDisabled') }}</span>
                <span v-if="user.is_public === 1" class="badge public-badge">{{ t('manageUsers.badgePublic') }}</span>
                <span v-if="user.is_disabled === 0 && user.is_public === 0" class="text-muted">{{ t('manageUsers.badgePrivate') }}</span>
              </div>
            </td>
            <td>
              <span class="create-time">{{ formatCreateTime(user.created_at) }}</span>
            </td>
            <td>
              <div class="action-buttons">
                <button
                  class="action-btn-sm"
                  @click="openEditUserDialog(user)"
                  :title="t('manageUsers.editSpace')"
                >
                  <Icon icon="mdi:pencil" :width="16" :height="16" />
                </button>

                <button
                  class="action-btn-sm"
                  :class="{ active: user.is_disabled === 1 }"
                  @click="handleUpdateUser(user, 'is_disabled', user.is_disabled === 0)"
                  :title="user.is_disabled === 1 ? t('manageUsers.enable') : t('manageUsers.disable')"
                >
                  <Icon :icon="user.is_disabled === 1 ? 'mdi:check-circle' : 'mdi:block-helper'" :width="16" :height="16" />
                </button>

                <button
                  class="action-btn-sm"
                  :class="{ active: user.is_public === 1 }"
                  @click="handleUpdateUser(user, 'is_public', user.is_public === 0)"
                  :title="user.is_public === 1 ? t('manageUsers.setPrivate') : t('manageUsers.setPublic')"
                >
                  <Icon :icon="user.is_public === 1 ? 'mdi:eye' : 'mdi:eye-off'" :width="16" :height="16" />
                </button>

                <button
                  class="action-btn-sm"
                  :class="{ active: user.is_default === 1 }"
                  @click="handleUpdateUser(user, 'is_default', user.is_default === 0)"
                  :title="user.is_default === 1 ? t('manageUsers.unsetDefault') : t('manageUsers.setDefault')"
                >
                  <Icon :icon="user.is_default === 1 ? 'mdi:star' : 'mdi:star-outline'" :width="16" :height="16" />
                </button>

                <button
                  class="action-btn-sm"
                  @click="openChangePasswordDialog(user)"
                  :title="t('manageUsers.changePassword')"
                >
                  <Icon icon="mdi:key-change" :width="16" :height="16" />
                </button>

                <button
                  v-if="user.id !== appStore.currentUser?.id"
                  class="action-btn-sm danger"
                  @click="handleDeleteUser(user)"
                  :title="t('manageUsers.deleteSpace')"
                >
                  <Icon icon="mdi:delete" :width="16" :height="16" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="users.length === 0" class="empty-state">
        <p>{{ t('manageUsers.empty') }}</p>
      </div>
    </div>

    <!-- 添加用户对话框 -->
    <Dialog
      :model-value="showAddUserDialog"
      @update:model-value="showAddUserDialog = $event"
      :title="t('manageUsers.addSpace')"
      :max-width="'450px'"
    >
      <div class="form-content">
        <div class="form-row">
          <label>
            <Icon icon="mdi:account-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.thSpaceId') }}</span>
          </label>
          <input
            v-model="newUserForm.username"
            type="text"
            :placeholder="t('manageUsers.usernamePlaceholder')"
            autocomplete="username"
          />
        </div>

        <div class="form-row">
          <label>
            <Icon icon="mdi:key-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.passwordLabel') }}</span>
          </label>
          <input
            v-model="newUserForm.password"
            type="password"
            :placeholder="t('manageUsers.passwordPlaceholder')"
            autocomplete="new-password"
          />
        </div>

        <div class="form-row">
          <label>
            <Icon icon="mdi:shield-account-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.thSpaceType') }}</span>
          </label>
          <select v-model="newUserForm.role">
            <option value="user">{{ t('manageUsers.roleUser') }}</option>
            <option value="admin">{{ t('manageUsers.roleAdmin') }}</option>
          </select>
        </div>

        <div class="form-row checkbox-row">
          <label>
            <input
              type="checkbox"
              v-model="newUserForm.is_public"
            />
            <Icon icon="mdi:eye-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.publicSpace') }}</span>
          </label>
        </div>

        <div class="form-row checkbox-row">
          <label>
            <input
              type="checkbox"
              v-model="newUserForm.is_default"
            />
            <Icon icon="mdi:star-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.defaultSpace') }}</span>
          </label>
        </div>
      </div>

      <template #footer>
        <div class="modal-actions">
          <button class="btn" @click="showAddUserDialog = false">
            <Icon icon="mdi:close" :width="16" :height="16" />
            <span>{{ t('common.cancel') }}</span>
          </button>
          <button
            class="btn btn-primary"
            @click="handleCreateUser"
            :disabled="userLoading"
          >
            <Icon v-if="userLoading" icon="mdi:loading" :width="16" :height="16" class="rotating" />
            <Icon v-else icon="mdi:check" :width="16" :height="16" />
            <span>{{ userLoading ? t('common.creating') : t('common.create') }}</span>
          </button>
        </div>
      </template>
    </Dialog>

    <!-- 编辑用户对话框 -->
    <Dialog
      :model-value="showEditUserDialog"
      @update:model-value="showEditUserDialog = $event"
      :title="t('manageUsers.editSpace')"
      :max-width="'450px'"
    >
      <div class="form-content">
        <div class="form-row">
          <label>
            <Icon icon="mdi:account-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.thSpaceId') }}</span>
          </label>
          <input
            v-model="editUserForm.username"
            type="text"
            :placeholder="t('manageUsers.usernamePlaceholder')"
            autocomplete="off"
          />
        </div>

        <div class="form-row">
          <label>
            <Icon icon="mdi:shield-account-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.thSpaceType') }}</span>
          </label>
          <select
            v-model="editUserForm.role"
            :disabled="editingUser?.id === appStore.currentUser?.id"
          >
            <option value="user">{{ t('manageUsers.roleUser') }}</option>
            <option value="admin">{{ t('manageUsers.roleAdmin') }}</option>
          </select>
          <span v-if="editingUser?.id === appStore.currentUser?.id" class="form-hint">{{ t('manageUsers.cannotChangeOwnType') }}</span>
        </div>

        <div class="form-row checkbox-row">
          <label>
            <input
              type="checkbox"
              v-model="editUserForm.is_public"
            />
            <Icon icon="mdi:eye-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.publicSpace') }}</span>
          </label>
        </div>

        <div class="form-row checkbox-row">
          <label>
            <input
              type="checkbox"
              v-model="editUserForm.is_default"
            />
            <Icon icon="mdi:star-outline" :width="16" :height="16" />
            <span>{{ t('manageUsers.defaultSpace') }}</span>
          </label>
        </div>
      </div>

      <template #footer>
        <div class="modal-actions">
          <button class="btn" @click="showEditUserDialog = false">
            <Icon icon="mdi:close" :width="16" :height="16" />
            <span>{{ t('common.cancel') }}</span>
          </button>
          <button
            class="btn btn-primary"
            @click="handleSaveEditUser"
            :disabled="userLoading"
          >
            <Icon v-if="userLoading" icon="mdi:loading" :width="16" :height="16" class="rotating" />
            <Icon v-else icon="mdi:check" :width="16" :height="16" />
            <span>{{ userLoading ? t('common.saving') : t('common.save') }}</span>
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
  </div>
</template>

<style scoped lang="scss">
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

/* 表单内容（添加用户对话框） */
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

.form-hint {
  font-size: 12px;
  color: var(--text-light);
}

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

@media (max-width: 768px) {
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
</style>

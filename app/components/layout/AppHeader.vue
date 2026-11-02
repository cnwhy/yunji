<script setup lang="ts">
import { watch, computed, nextTick, onUnmounted, onMounted, ref } from 'vue'
import EnvSwitcher from '~/components/common/EnvSwitcher.vue'
import ChangePasswordDialog from '~/components/common/ChangePasswordDialog.vue'
import LanguageMenu from '~/components/common/LanguageMenu.vue'
import Icon from '~/components/Icon.vue'

const appStore = useAppStore()
const { hasSession, isAuthenticated, isViewingAsPublic } = useAuth()
const { theme, toggleTheme } = useTheme()
const { settings: siteSettings } = useSiteSettings()
const { t } = useI18n()

// 切换公开空间（整页跳转 /u/<username>，地址栏保留该 URL，服务端渲染正确身份）
const handleSwitchPublicUser = (username: string) => {
  closeAllMenus()
  if (import.meta.client) {
    window.location.href = `/u/${encodeURIComponent(username)}`
  }
}

// 返回自己的账号（清除公开空间选择后整页回到首页）
const handleSwitchToSelf = () => {
  closeAllMenus()
  if (import.meta.client) {
    document.cookie = 'public_user_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
    window.location.href = '/'
  }
}

onMounted(() => {
  // 获取公开用户列表
  appStore.fetchPublicUsers()
})

// 更多菜单状态
const showMoreMenu = ref(false)
// 用户菜单状态
const showUserMenu = ref(false)

// 切换更多菜单
const toggleMoreMenu = () => {
  showMoreMenu.value = !showMoreMenu.value
  showUserMenu.value = false
}

// 切换用户菜单
const toggleUserMenu = () => {
  showUserMenu.value = !showUserMenu.value
  showMoreMenu.value = false
}

// 关闭所有菜单
const closeAllMenus = () => {
  showMoreMenu.value = false
  showUserMenu.value = false
}

// 点击其它地方关闭菜单
const handleDocumentClick = (e: MouseEvent) => {
  const target = e.target as HTMLElement
  if (!target.closest('.user-dropdown-wrapper') && !target.closest('.more-menu-wrapper')) {
    closeAllMenus()
  }
}

// 是否有任何菜单展开
const isAnyMenuOpen = computed(() => showMoreMenu.value || showUserMenu.value)

// 监听菜单状态变化，动态绑定/解绑全局点击事件
watch(isAnyMenuOpen, (isOpen) => {
  if (isOpen) {
    // 延迟绑定，防止触发当前的点击事件冒泡立即关闭菜单
    nextTick(() => {
      document.addEventListener('click', handleDocumentClick)
    })
  } else {
    document.removeEventListener('click', handleDocumentClick)
  }
})

// 组件卸载时确保解绑事件，防止潜在的内存泄漏
onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick)
})

// 主题切换并关闭菜单
const handleToggleTheme = () => {
  toggleTheme()
  closeAllMenus()
}

// 定义事件
const emit = defineEmits<{
  addSite: [categoryId: string]
  openManage: []
  openLogin: []
  logout: []
}>()

// 处理添加网站
const handleAddSite = () => {
  emit('addSite', '')
  closeAllMenus()
}

// 打开管理模态框
const handleOpenManage = () => {
  emit('openManage')
  closeAllMenus()
}

// 打开登录模态框
const handleOpenLogin = () => {
  emit('openLogin')
  closeAllMenus()
}

// 退出登录
const handleLogout = () => {
  emit('logout')
  closeAllMenus()
}

// 修改密码相关
const showChangePasswordDialog = ref(false)

// 打开修改密码对话框
const handleOpenChangePassword = () => {
  showChangePasswordDialog.value = true
  closeAllMenus()
}

// 修改密码成功回调
const handleChangePasswordSuccess = () => {
  // 密码修改成功后，session已被清除，需要重新登录
}

// 修改密码后登出
const handlePasswordChangeLogout = () => {
  emit('logout')
}
</script>

<template>

  <header @click="closeAllMenus" class="app-header">
    <!-- 左侧：品牌 -->
    <div class="header-left">
      <div class="header-brand">
        <template v-if="siteSettings.site_icon">
          <Icon :icon="siteSettings.site_icon" :width="32" :height="32" class="brand-icon" />
        </template>
        <img v-else class="brand-logo" src="/logo.svg" :alt="t('app.name') + ' Logo'" />
        <h1 class="brand-title desktop-only">{{ siteSettings.site_name || t('app.name') }}</h1>
      </div>
      <!-- 桌面端环境切换 -->
      <div v-if="appStore?.environments?.length" class="header-env desktop-only">
        <ClientOnly>
          <EnvSwitcher :environments="appStore.environments" :current-env-id="appStore.currentEnvId"
            @change="(envId: string) => appStore.setCurrentEnv(envId)" />
        </ClientOnly>
      </div>
    </div>

    <!-- 中间：移动端环境切换 -->
    <div v-if="appStore?.environments?.length" class="header-center mobile-only">
      <ClientOnly>
        <EnvSwitcher :environments="appStore.environments" :current-env-id="appStore.currentEnvId"
          @change="(envId: string) => appStore.setCurrentEnv(envId)" />
      </ClientOnly>
    </div>

    <!-- 右侧：操作按钮 -->
    <div class="header-right">
      <!-- 添加按钮 -->
      <button v-if="isAuthenticated" class="btn btn-primary" @click="handleAddSite">
        <Icon icon="mdi:plus" :width="18" :height="18" /><span class="btn-text">{{ t('header.add') }}</span>
      </button>

      <!-- 桌面端：直接显示按钮和用户信息 -->
      <div class="header-actions desktop-only">
        <!-- 情况 1：已登录状态（含“已登录但浏览公开空间”） -->
        <div v-if="hasSession" class="user-dropdown-wrapper" @click.stop>
          <div class="user-profile-trigger" :class="{ active: showUserMenu, public: isViewingAsPublic }"
            @click="toggleUserMenu">
            <div class="user-avatar-placeholder" :class="{ 'public-avatar': isViewingAsPublic }">
              {{ (isViewingAsPublic ? appStore.currentUser : appStore.sessionUser)?.username?.charAt(0).toUpperCase() || 'U' }}
            </div>
            <span class="username">{{ (isViewingAsPublic ? appStore.currentUser : appStore.sessionUser)?.username }}</span>
            <span v-if="isViewingAsPublic" class="user-badge">{{ t('header.publicBadge') }}</span>
            <Icon icon="mdi:chevron-down" class="arrow-icon" :class="{ rotated: showUserMenu }" :width="16"
              :height="16" />
          </div>

          <!-- 已登录用户下拉菜单 -->
          <Transition name="fade-slide">
            <div v-if="showUserMenu" class="user-dropdown-menu">
              <div class="user-dropdown-header">
                <div class="user-avatar-placeholder large">
                  {{ appStore.sessionUser?.username?.charAt(0).toUpperCase() || 'U' }}
                </div>
                <div class="user-details">
                  <div class="user-name">{{ appStore.sessionUser?.username }}</div>
                  <div class="user-role">{{ t('header.currentSpace') }}</div>
                </div>
              </div>

              <!-- 正在浏览公开空间的提示 & 返回 -->
              <template v-if="isViewingAsPublic">
                <div class="viewing-as-banner">
                  <Icon icon="mdi:eye-outline" :width="15" :height="15" />
                  <span>{{ t('header.viewingSpace', { name: appStore.currentUser?.username }) }}</span>
                </div>
                <button class="dropdown-item" @click="handleSwitchToSelf">
                  <Icon icon="mdi:account-arrow-left" :width="18" :height="18" />
                  <span>{{ t('header.backToMySpace') }}</span>
                </button>
              </template>

              <div class="dropdown-divider"></div>

              <button v-if="isAuthenticated" class="dropdown-item" @click="handleOpenManage">
                <Icon icon="mdi:cog" :width="18" :height="18" />
                <span>{{ t('header.manageSettings') }}</span>
              </button>

              <button v-if="isAuthenticated" class="dropdown-item" @click="handleOpenChangePassword">
                <Icon icon="mdi:key-change" :width="18" :height="18" />
                <span>{{ t('header.changePassword') }}</span>
              </button>

              <!-- 切换浏览空间 / 我的账号 -->
              <div v-if="appStore.switchablePublicUsers.length > 0" class="public-switch-section">
                <div class="section-title">
                  <Icon icon="mdi:account-switch" :width="14" :height="14" />
                  <span>{{ t('header.switchBrowseSpace') }}</span>
                </div>
                <div class="public-users-list">
                  <button class="public-user-item" :class="{ active: !isViewingAsPublic }" @click="handleSwitchToSelf">
                    <span class="bullet">•</span>
                    <span class="u-name">{{ t('header.mySpace', { name: appStore.sessionUser?.site_name || appStore.sessionUser?.username }) }}</span>
                    <Icon v-if="!isViewingAsPublic" icon="mdi:check" class="check-icon" :width="14" :height="14" />
                  </button>
                  <button v-for="u in appStore.switchablePublicUsers" :key="u.id" class="public-user-item"
                    :class="{ active: isViewingAsPublic && appStore.currentUser?.id === u.id }"
                    @click="handleSwitchPublicUser(u.username)">
                    <span class="bullet">•</span>
                    <span class="u-name">{{ u.site_name || u.username }}</span>
                    <Icon v-if="isViewingAsPublic && appStore.currentUser?.id === u.id" icon="mdi:check"
                      class="check-icon" :width="14" :height="14" />
                  </button>
                </div>
              </div>

              <div class="dropdown-divider"></div>

              <button class="dropdown-item" @click="handleToggleTheme">
                <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="18"
                  :height="18" />
                <span>{{ theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme') }}</span>
              </button>
              <div class="lang-menu-row">
                <LanguageMenu :show-name="true" fill />
              </div>

              <div class="dropdown-divider"></div>

              <button class="dropdown-item logout-item" @click="handleLogout">
                <Icon icon="mdi:logout" :width="18" :height="18" />
                <span>{{ t('header.logout') }}</span>
              </button>
            </div>
          </Transition>
        </div>

        <!-- 情况 2：未登录状态 -->
        <template v-else>
          <!-- 无论如何，未登录状态下都提供一个登录按钮 -->
          <button class="btn btn-primary login-btn" @click="handleOpenLogin">
            <Icon icon="mdi:login" :width="18" :height="18" />
            <span>{{ t('header.login') }}</span>
          </button>
          <!-- 2.1：未登录但有公开用户信息（查看他人公开空间） -->
          <div v-if="appStore.currentUser" class="user-dropdown-wrapper" @click.stop>
            <div class="user-profile-trigger public" @click="toggleUserMenu" :class="{ active: showUserMenu }">
              <div class="user-avatar-placeholder public-avatar">
                {{ appStore.currentUser?.username?.charAt(0).toUpperCase() || 'U' }}
              </div>
              <span class="username">{{ appStore.currentUser?.username }}</span>
              <span class="user-badge">{{ t('header.publicBadge') }}</span>
              <Icon icon="mdi:chevron-down" class="arrow-icon" :class="{ rotated: showUserMenu }" :width="16"
                :height="16" />
            </div>

            <!-- 公开空间下拉菜单 -->
            <Transition name="fade-slide">
              <div v-if="showUserMenu" class="user-dropdown-menu">
                <div class="user-dropdown-header">
                  <div class="user-avatar-placeholder large public-avatar">
                    {{ appStore.currentUser?.username?.charAt(0).toUpperCase() || 'U' }}
                  </div>
                  <div class="user-details">
                    <div class="user-name">{{ appStore.currentUser?.username }}</div>
                    <div class="user-role">{{ t('header.publicSpace') }}</div>
                  </div>
                </div>

                <div class="dropdown-divider"></div>

                <!-- 切换公开空间 (多个公开用户且未登录时) -->
                <div v-if="!isAuthenticated && appStore.publicUsers.length > 1" class="public-switch-section">
                  <div class="section-title">
                    <Icon icon="mdi:account-switch" :width="14" :height="14" />
                    <span>{{ t('header.switchPublicSpace') }}</span>
                  </div>
                  <div class="public-users-list">
                    <button v-for="u in appStore.publicUsers" :key="u.id" class="public-user-item"
                      :class="{ active: appStore.currentUser?.id === u.id }" @click="handleSwitchPublicUser(u.username)">
                      <span class="bullet">•</span>
                      <span class="u-name">{{ u.site_name || u.username }}</span>
                      <Icon v-if="appStore.currentUser?.id === u.id" icon="mdi:check" class="check-icon" :width="14"
                        :height="14" />
                    </button>
                  </div>
                  <div class="dropdown-divider"></div>
                </div>

                <button class="dropdown-item" @click="handleToggleTheme">
                  <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="18"
                    :height="18" />
                  <span>{{ theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme') }}</span>
                </button>
                <div class="lang-menu-row">
                  <LanguageMenu :show-name="true" fill />
                </div>

                <div class="dropdown-divider"></div>

                <button class="dropdown-item" @click="handleOpenLogin">
                  <Icon icon="mdi:login" :width="18" :height="18" />
                  <span>{{ t('header.loginSpace') }}</span>
                </button>
              </div>
            </Transition>
          </div>

          <!-- 2.2：纯粹未登录且无公开用户信息时，直接展示主题切换按钮与语言选择 -->
          <div v-else class="theme-lang-row inline">
            <button class="btn btn-icon" @click="toggleTheme" :title="theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')">
              <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="20" :height="20" />
            </button>
            <LanguageMenu />
          </div>


        </template>
      </div>

      <!-- 移动端：更多菜单 -->
      <div class="more-menu-wrapper mobile-only" @click.stop>
        <button class="btn btn-icon more-menu-btn" @click="toggleMoreMenu" :title="t('header.moreOptions')">
          <Icon icon="mdi:dots-vertical" :width="20" :height="20" />
        </button>

        <!-- 下拉菜单 -->
        <Transition name="fade-slide">
          <div v-if="showMoreMenu" class="more-dropdown">
            <!-- 移动端已登录：展示用户信息头部 -->
            <div v-if="hasSession" class="mobile-user-header">
              <div class="user-avatar-placeholder">
                {{ appStore.sessionUser?.username?.charAt(0).toUpperCase() || 'U' }}
              </div>
              <div class="user-details">
                <div class="user-name">{{ appStore.sessionUser?.username }}</div>
                <div class="user-role">
                  {{ isViewingAsPublic ? t('header.viewingSpace', { name: appStore.currentUser?.username }) : t('header.currentSpace') }}
                </div>
              </div>
            </div>

            <!-- 移动端未登录但有公开用户信息：展示公开空间头部 -->
            <div v-else-if="appStore.currentUser" class="mobile-user-header public">
              <div class="user-avatar-placeholder public-avatar">
                {{ appStore.currentUser?.username?.charAt(0).toUpperCase() || 'U' }}
              </div>
              <div class="user-details">
                <div class="user-name">{{ appStore.currentUser?.username }}</div>
                <div class="user-role">{{ t('header.publicSpace') }}</div>
              </div>
            </div>

            <div v-if="hasSession || appStore.currentUser" class="dropdown-divider"></div>

            <!-- 返回我的账号（已登录且浏览公开空间时） -->
            <button v-if="isViewingAsPublic" @click="handleSwitchToSelf">
              <Icon icon="mdi:account-arrow-left" :width="18" :height="18" />
              <span>{{ t('header.backToMySpace') }}</span>
            </button>

            <!-- 切换浏览空间 -->
            <div
              v-if="(hasSession && appStore.switchablePublicUsers.length > 0) || (!hasSession && appStore.publicUsers.length > 1)"
              class="public-switch-section mobile">
              <div class="section-title">
                <Icon icon="mdi:account-switch" :width="14" :height="14" />
                <span>{{ t('header.switchBrowseSpace') }}</span>
              </div>
              <div class="public-users-list">
                <button v-if="hasSession" class="public-user-item" :class="{ active: !isViewingAsPublic }"
                  @click="handleSwitchToSelf">
                  <span class="bullet">•</span>
                  <span class="u-name">{{ t('header.mySpace', { name: appStore.sessionUser?.site_name || appStore.sessionUser?.username }) }}</span>
                  <Icon v-if="!isViewingAsPublic" icon="mdi:check" class="check-icon" :width="14" :height="14" />
                </button>
                <button v-for="u in appStore.switchablePublicUsers" :key="u.id" class="public-user-item"
                  :class="{ active: isViewingAsPublic && appStore.currentUser?.id === u.id }"
                  @click="handleSwitchPublicUser(u.username)">
                  <span class="bullet">•</span>
                  <span class="u-name">{{ u.username }}</span>
                  <Icon v-if="isViewingAsPublic && appStore.currentUser?.id === u.id" icon="mdi:check"
                    class="check-icon" :width="14" :height="14" />
                </button>
              </div>
              <div class="dropdown-divider"></div>
            </div>

            <button v-if="isAuthenticated" @click="handleOpenManage">
              <Icon icon="mdi:cog" :width="18" :height="18" />
              <span>{{ t('header.manageSettings') }}</span>
            </button>

            <button v-if="isAuthenticated" @click="handleOpenChangePassword">
              <Icon icon="mdi:key-change" :width="18" :height="18" />
              <span>{{ t('header.changePassword') }}</span>
            </button>

            <button @click="handleToggleTheme">
              <Icon :icon="theme === 'dark' ? 'mdi:white-balance-sunny' : 'mdi:weather-night'" :width="18"
                :height="18" />
              <span>{{ theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme') }}</span>
            </button>
            <div class="lang-menu-row">
              <LanguageMenu :show-name="true" fill />
            </div>

            <button v-if="!hasSession" @click="handleOpenLogin">
              <Icon icon="mdi:login" :width="18" :height="18" />
              <span>{{ t('header.login') }}</span>
            </button>

            <button v-else @click="handleLogout" class="logout-item">
              <Icon icon="mdi:logout" :width="18" :height="18" />
              <span>{{ t('header.logout') }}</span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </header>

  <!-- 修改密码对话框 -->
  <ChangePasswordDialog v-model="showChangePasswordDialog" :user-id="appStore.sessionUser?.id"
    :username="appStore.sessionUser?.username" :is-admin="appStore.sessionUser?.role === 'admin'"
    @success="handleChangePasswordSuccess" @logout="handlePasswordChangeLogout" />

</template>

<style scoped lang="scss">
.user-dropdown-wrapper {
  position: relative;
}

/* 主题切换 + 语言选择 并排 */
.theme-lang-row {
  display: flex;
  align-items: center;
  gap: 2px;

  > :first-child {
    flex: 1;
    min-width: 0;
  }

  &.inline {
    gap: 4px;

    > :first-child {
      flex: 0 0 auto;
      min-width: auto;
    }
  }
}

/* 下拉菜单内：语言选择单独占一行 */
.lang-menu-row {
  display: flex;
  width: 100%;
  margin-top: 2px;
}

.user-profile-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 6px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  cursor: pointer;
  user-select: none;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover,
  &.active {
    border-color: var(--primary);
    background: var(--hover-bg);
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.08);
  }

  &.public {

    &:hover,
    &.active {
      border-color: #10b981;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.08);
    }
  }

  .username {
    font-size: 0.9rem;
    font-weight: 550;
    color: var(--text);
    max-width: 100px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-badge {
    font-size: 0.7rem;
    font-weight: 600;
    color: #10b981;
    background: rgba(16, 185, 129, 0.08);
    padding: 1px 5px;
    border-radius: 10px;
    border: 1px solid rgba(16, 185, 129, 0.15);
    line-height: 1;
    flex-shrink: 0;
  }

  .arrow-icon {
    color: var(--text-light);
    transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);

    &.rotated {
      transform: rotate(180deg);
      color: var(--primary);
    }
  }
}

.user-avatar-placeholder {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.25);
  transition: transform 0.25s;

  &.public-avatar {
    background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
    box-shadow: 0 2px 4px rgba(16, 185, 129, 0.25);
  }

  &.large {
    width: 44px;
    height: 44px;
    font-size: 18px;
    box-shadow: 0 4px 8px rgba(59, 130, 246, 0.3);

    &.public-avatar {
      box-shadow: 0 4px 8px rgba(16, 185, 129, 0.3);
    }
  }
}

.user-dropdown-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  padding: 8px;
  min-width: 220px;
  z-index: 100;
  backdrop-filter: blur(8px);
}

.user-dropdown-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  margin-bottom: 4px;
}

.user-details {
  display: flex;
  flex-direction: column;
  min-width: 0;

  .user-name {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-role {
    font-size: 0.75rem;
    color: var(--text-light);
    margin-top: 1px;
  }
}

.dropdown-divider {
  height: 1px;
  background: var(--border);
  margin: 6px 0;
}

.dropdown-item {
  display: flex;
  width: 100%;
  padding: 10px 12px;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 0.9rem;
  cursor: pointer;
  border-radius: 8px;
  align-items: center;
  gap: 10px;
  transition: all 0.2s ease;

  &:hover {
    background: var(--hover-bg);
    color: var(--primary);
    transform: translateX(2px);
  }

  &.logout-item {
    color: var(--danger);

    &:hover {
      background: rgba(239, 68, 68, 0.08);
      color: var(--danger);
      transform: translateX(2px);
    }
  }
}

/* 移动端下拉菜单优化 */
.mobile-user-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px 10px;

  &.public {
    .user-avatar-placeholder {
      background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
      box-shadow: 0 2px 4px rgba(16, 185, 129, 0.2);
    }
  }

  .user-avatar-placeholder {
    width: 32px;
    height: 32px;
    font-size: 14px;
    box-shadow: 0 2px 4px rgba(59, 130, 246, 0.2);
  }

  .user-details {
    display: flex;
    flex-direction: column;
    min-width: 0;

    .user-name {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .user-role {
      font-size: 0.75rem;
      color: var(--text-light);
      margin-top: 1px;
    }
  }
}

.more-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  padding: 8px;
  min-width: 200px;
  z-index: 100;
  backdrop-filter: blur(8px);

  button {
    display: flex;
    width: 100%;
    padding: 10px 12px;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 0.9rem;
    cursor: pointer;
    border-radius: 8px;
    text-align: left;
    align-items: center;
    gap: 10px;
    transition: all 0.2s ease;

    &:hover {
      background: var(--hover-bg);
      color: var(--primary);
      transform: translateX(2px);
    }

    &.logout-item {
      color: var(--danger);

      &:hover {
        background: rgba(239, 68, 68, 0.08);
        color: var(--danger);
        transform: translateX(2px);
      }
    }
  }
}

.viewing-as-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 8px 4px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.08);
  color: #10b981;
  font-size: 0.78rem;

  strong {
    font-weight: 600;
  }
}

.public-switch-section {
  padding: 6px 8px;

  &.mobile {
    padding: 6px 12px;
  }

  .section-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-light);
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    padding-left: 4px;
  }

  .public-users-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 160px;
    overflow-y: auto;
    padding-right: 2px;

    /* 自定义滚动条 */
    &::-webkit-scrollbar {
      width: 4px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--border);
      border-radius: 4px;
    }

    &::-webkit-scrollbar-thumb:hover {
      background: var(--text-light);
    }
  }

  .public-user-item {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 6px 10px;
    border: none;
    background: transparent;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.85rem;
    color: var(--text);
    transition: all 0.2s ease;
    text-align: left;
    gap: 8px;

    &:hover {
      background: var(--hover-bg);
      color: #10b981;
      transform: translateX(2px);
    }

    &.active {
      background: rgba(16, 185, 129, 0.08);
      color: #10b981;
      font-weight: 550;
    }

    .bullet {
      font-size: 1rem;
      line-height: 1;
      opacity: 0.5;
    }

    .u-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .check-icon {
      color: #10b981;
      flex-shrink: 0;
    }
  }
}

/* transition animations */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.95);
}
</style>

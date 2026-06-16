# 系统设置功能实现计划

## 任务 1: 数据库与类型定义

### 1.1 添加 system_settings 表 - server/database.ts
在 `initializeDatabase()` 的 CREATE TABLE 区域末尾添加：
```sql
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)
```

### 1.2 添加类型定义 - app/types/database.ts
```typescript
export interface SystemSetting {
  key: string
  value: string
  updated_at?: string
}

export interface SiteSettings {
  site_name: string
  site_icon: string
}
```

## 任务 2: 服务端 API

### 2.1 创建 server/api/settings/index.get.ts
- GET 获取所有 settings，返回 `Record<string, string>` 格式
- 公开接口（不需登录）

### 2.2 创建 server/api/settings/index.put.ts
- PUT 接收 `Record<string, string>` body
- 需要 admin 权限
- 批量更新设置

### 2.3 更新认证中间件 - server/middleware/auth.ts
- 将 `/api/settings` 加入 `publicPaths`（GET 公开，PUT 需认证）

## 任务 3: 前端 Store

### 3.1 更新 app/stores/app.ts
- 新增 `siteSettings` state: `{ site_name: '云笈', site_icon: '' }`
- 新增 `loadSettings()` action: GET `/api/settings`
- 新增 `updateSettings(settings)` action: PUT `/api/settings`
- 在 `checkAuth()` 成功后（有 currentUser）和 `loadData()` 时加载 settings
- 在 `logout()` 时重置 settings

## 任务 4: 管理模态框添加系统设置标签页

### 4.1 更新 app/components/modal/ManageModal.vue
- 添加 `activeTab` 选项 `'settings'`
- 添加系统设置标签页按钮（管理员可见）
- 新增"系统设置"标签内容：
  - 站点名称: input 输入框
  - 站点图标: 使用 IconifyPicker 组件
  - 保存按钮

## 任务 5: 页面应用设置

### 5.1 更新 app/components/layout/AppHeader.vue
- 品牌区域的 `<title>` 和 Logo 使用 `siteSettings` 中的值
- 若 `site_icon` 为空，默认使用 `/logo.svg`

### 5.2 更新 app/pages/index.vue
- `useHead` 动态使用 `siteSettings.site_name`

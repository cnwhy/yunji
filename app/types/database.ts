// 数据库类型定义

export interface User {
  id: string
  username: string
  role: 'admin' | 'user'
  isLoggedIn?: boolean  // 是否已登录：true=已登录，false=匿名访问
  is_disabled?: number  // 0: 启用, 1: 禁用
  is_public?: number    // 0: 私有, 1: 公开
  is_default?: number   // 0: 非默认, 1: 默认用户
  site_name?: string    // 空间设置中配置的显示名称
  created_at?: string
}

export interface Category {
  id: string
  name: string
  sort_order: number
  user_id?: string
  created_at?: string
}

export interface Environment {
  id: string
  name: string
  color: string
  sort_order: number
  user_id?: string
  created_at?: string
}

export interface SiteUrl {
  id?: string
  site_id?: string
  environment_id: string
  url: string
  user_id?: string
}

export interface SystemSetting {
  key: string
  value: string
  updated_at?: string
}

export interface SiteSettings {
  site_name: string
  site_icon: string
  bg_image: string
  bg_color: string
  bg_image_dark: string
  bg_color_dark: string
}

export interface Site {
  id: string
  name: string
  category_id: string | null
  icon: string | null
  sort_order: number
  remark?: string
  user_id?: string
  created_at?: string
  category?: { name: string }
  site_urls?: SiteUrl[]
}

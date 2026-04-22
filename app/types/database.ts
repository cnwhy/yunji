// 数据库类型定义

export interface Category {
  id: string
  name: string
  sort_order: number
  created_at?: string
}

export interface Environment {
  id: string
  name: string
  color: string
  sort_order: number
  created_at?: string
}

export interface SiteUrl {
  id?: string
  site_id?: string
  environment_id: string
  url: string
}

export interface Site {
  id: string
  name: string
  category_id: string | null
  icon: string | null
  sort_order: number
  created_at?: string
  category?: { name: string }
  site_urls?: SiteUrl[]
}

export interface BackupData {
  version: string
  exportedAt: string
  categories: Category[]
  environments: Environment[]
  sites: Site[]
  site_urls: SiteUrl[]
}

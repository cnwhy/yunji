# 云笈 - 本地导航管理器

本地导航管理工具，默认使用 SQLite 数据库存储数据（支持 PostgreSQL / Supabase），无需登录即可使用。

> "云笈"取自《云笈七签》，意为收藏珍贵典籍的书箱，象征云端知识的宝库。

## 主要特性

- 🗂️ 分类管理：支持创建和管理多个分类
- 🌍 环境切换：支持多环境（开发、测试、生产等）
- 🔗 网站管理：添加、编辑、删除网站导航链接
- 🎨 主题切换：支持亮色/暗色主题
- 📱 响应式设计：支持桌面和移动端
- 💾 多数据库支持：默认 SQLite（本地存储，零配置），可切换 PostgreSQL / Supabase
- 🚀 拖拽排序：支持拖拽调整分类和网站顺序
- 📦 数据备份恢复：支持数据导入导出（SQLite 全库快照 / 跨数据库 JSON 备份）
- 🎯 Iconify 图标：支持丰富的图标库，可自定义图标

## 技术栈

- **前端框架**: Nuxt 3 (Vue 3)
- **状态管理**: Pinia
- **UI 组件**: Reka UI
- **数据库**: Drizzle ORM（SQLite via better-sqlite3 / PostgreSQL via postgres.js）
- **样式**: SCSS
- **图标**: Iconify
- **类型安全**: TypeScript

## 安装和运行

### 前置要求

- Node.js 20+ 
- npm 或 yarn

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

应用将在 http://localhost:3000 运行

### 构建生产版本

```bash
npm run build
npm run preview
```

## 🐳 Docker 部署

### 快速开始

```bash
docker run -d --name yunji -p 3000:3000 -v yunji-data:/app/data ghcr.io/cnwhy/yunji:latest
```

### 前置说明

本项目采用双服务架构：
- **主应用服务 (yunji)**: 提供导航管理界面，默认端口 3000
- **可选的 Iconify 代理服务 (yunji-iconify)**: 提供图标代理服务，默认端口 3100

> Iconify服务是给站点提供 Icon 支持, 默认使用的是官方提供的 API, 也可以通过 `NUXT_PUBLIC_ICONIFY_API_URL` 环境变量指定自建的 [iconfiy/api](https://github.com/iconify/api) 服务;
> 由于官方的 `iconfiy api` 没有构建 arm64 的镜像，所以我这里简单加了一个 yunji-iconify 标签的镜像，支持 amd64 和 arm64 的环境, 以应对少量纯内网需求的况。


根据网络环境选择对应的部署方式：

---

### 场景一：容器无外网，客户端有外网

**说明**: Iconify 图标直接从官方 CDN 加载

**关键点**: `NUXT_PUBLIC_USE_ICONIFY_PROXY=false`（默认值 false）

```yaml
# docker-compose.yml
version: '3.8'
services:
  yunji:
    image: ghcr.io/cnwhy/yunji:latest
    ports:
      - "3000:3000"
    environment:
      - NUXT_PUBLIC_USE_ICONIFY_PROXY=false
    volumes:
      - yunji-data:/app/data
```

或使用 docker run:

```bash
docker run -d --name yunji -p 3000:3000 -v yunji-data:/app/data ghcr.io/cnwhy/yunji:latest
```

---

### 场景二：容器有外网，客户端无外网

**说明**: 客户端使用服务端代理的 Iconify API

**关键点**: `NUXT_PUBLIC_USE_ICONIFY_PROXY=true`

```yaml
# docker-compose.yml
version: '3.8'
services:
  yunji:
    image: ghcr.io/cnwhy/yunji:latest
    ports:
      - "3000:3000"
    environment:
      - NUXT_PUBLIC_USE_ICONIFY_PROXY=true
    volumes:
      - yunji-data:/app/data
```

或使用 docker run:

```bash
docker run -d --name yunji -p 3000:3000 -e NUXT_PUBLIC_USE_ICONIFY_PROXY=true -v yunji-data:/app/data ghcr.io/cnwhy/yunji:latest
```

---

### 场景三：容器和客户端都无外网（纯内网）

**说明**: 不依赖第三方服务

**关键点**: 使用 `yunji:iconify-latest` 自行部署 Iconify API 服务

```yaml
#docker-compose.yml
version: '3.8'
services:
  yunji:
    image: ghcr.io/cnwhy/yunji:latest
    ports:
      - "3000:3000"
    environment:
      - NUXT_PUBLIC_ICONIFY_API_URL=http://yunji-iconify:3100
      - NUXT_PUBLIC_USE_ICONIFY_PROXY=true
    volumes:
      - yunji-data:/app/data
    depends_on:
      - yunji-iconify
    networks:
      - yunji-network

  yunji-iconify:
    image: ghcr.io/cnwhy/yunji:iconify-latest
    expose:
      - "3100"
    networks:
      - yunji-network

volumes:
  yunji-data:

networks:
  yunji-network:
```

**说明**: 
- Iconify 代理服务需要从外网预先拉取镜像
- 后续访问使用自建Iconify服务，无需外网

---

### 数据持久化

**重要**: 所有场景都必须挂载数据卷，否则容器重启后数据将丢失！

数据存储在 `/app/data/navigation.db`

---

## 环境变量

项目支持以下环境变量配置：

### 基础配置

| 变量名 | 说明 | 默认值 | 示例 |
|--------|------|--------|------|
| `NUXT_PUBLIC_SITE_URL` | 站点访问地址 | `http://localhost:3000` | `https://nav.example.com` |
| `PORT` | 服务端口 | `3000` | `8080` |

### 数据库配置

| 变量名 | 说明 | 默认值 | 示例 |
|--------|------|--------|------|
| `DB_TYPE` | 数据库类型：`sqlite` / `postgres` / `supabase` | 自动推断 | `supabase` |
| `DATABASE_URL` | PostgreSQL 连接串（postgres 方言必填） | 无 | `postgres://postgres:pass@host:5432/postgres` |
| `DB_FILE_PATH` | SQLite 主库文件路径 | `data/navigation.db` | `/app/data/navigation.db` |
| `SESSION_DB_FILE_PATH` | SQLite 会话库文件路径 | `data/sessions.db` | `/app/data/sessions.db` |
| `PG_MAX_CONNECTIONS` | PostgreSQL 连接池大小 | `10` | `20` |

未设置 `DB_TYPE` 时，若 `DATABASE_URL` 以 `postgres://` 开头则自动使用 PostgreSQL，否则默认 SQLite。详见 [数据库配置指南](docs/DATABASE.md)。

#### 使用 Supabase

```bash
DB_TYPE=supabase
DATABASE_URL=postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

使用 Supavisor 事务模式端口（6543）时自动关闭预编译语句，无需额外配置。接入与迁移步骤见 [docs/DATABASE.md](docs/DATABASE.md)。

### Iconify 图标配置

| 变量名 | 说明 | 默认值 | 示例 |
|--------|------|--------|------|
| `NUXT_PUBLIC_ICONIFY_API_URL` | Iconify API 地址 | `https://api.iconify.design` | `http://yunji-iconify:3100` |
| `NUXT_PUBLIC_USE_ICONIFY_PROXY` | 启用服务端代理模式 | `false` | `true` |

### 环境变量组合行为

#### 模式 1：前端直连（默认）
```bash
NUXT_PUBLIC_USE_ICONIFY_PROXY=false
```
- 前端直接调用 `NUXT_PUBLIC_ICONIFY_API_URL` 指定的地址
- 如果未设置 `NUXT_PUBLIC_ICONIFY_API_URL`，则使用 Iconify 官方 CDN
- 适用于客户端可以访问外网或自建 Iconify 服务的场景

#### 模式 2：服务端代理
```bash
NUXT_PUBLIC_USE_ICONIFY_PROXY=true
```
- 前端通过后端 `/api/iconify-proxy` 接口获取图标
- 后端服务器代为请求 Iconify API 并返回数据
- 适用于客户端无法访问 Iconify API，但服务器可以访问的场景



## 数据库

默认使用 SQLite，数据库文件位于 `data/navigation.db`，首次运行时会自动创建数据库文件和所需的表结构。通过环境变量可切换为 PostgreSQL / Supabase（配置方法与迁移步骤见 [docs/DATABASE.md](docs/DATABASE.md)）。

### 数据库表结构

- **users**: 用户表
  - `id`: TEXT, 主键，唯一标识符
  - `username`: TEXT, 用户名，唯一
  - `password_hash`: TEXT, 密码哈希
  - `role`: TEXT, 角色（`admin` / `user`）
  - `is_disabled`: INTEGER, 是否禁用（0/1）
  - `is_public`: INTEGER, 是否为公共空间用户（0/1）
  - `is_default`: INTEGER, 是否为默认公共用户（0/1）
  - `created_at`: TEXT, 创建时间

- **categories**: 分类表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 分类名称，不能为空
  - `sort_order`: INTEGER, 排序值，默认为 0
  - `user_id`: TEXT, 所属用户 ID，可为空，外键关联 users 表（级联删除）

- **environments**: 环境表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 环境名称，不能为空
  - `color`: TEXT, 环境颜色，默认为 '#3b82f6'
  - `sort_order`: INTEGER, 排序值，默认为 0
  - `user_id`: TEXT, 所属用户 ID，可为空，外键关联 users 表（级联删除）

- **sites**: 网站表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 网站名称，不能为空
  - `icon`: TEXT, 网站图标，默认为空字符串
  - `category_id`: TEXT, 所属分类 ID，可为空，外键关联 categories 表（删除分类时置空）
  - `sort_order`: INTEGER, 排序值，默认为 0
  - `remark`: TEXT, 备注信息，默认为空字符串
  - `user_id`: TEXT, 所属用户 ID，可为空，外键关联 users 表（级联删除）

- **site_urls**: 网站 URL 表
  - `id`: TEXT, 主键，唯一标识符
  - `site_id`: TEXT, 关联的网站 ID，不能为空，外键关联 sites 表（级联删除）
  - `environment_id`: TEXT, 关联的环境 ID，不能为空，外键关联 environments 表（级联删除）
  - `url`: TEXT, URL 地址，不能为空
  - `user_id`: TEXT, 所属用户 ID，可为空，外键关联 users 表（级联删除）

- **system_settings**: 系统设置表
  - `key`: TEXT, 主键，设置项名称
  - `value`: TEXT, 设置项值
  - `updated_at`: TEXT, 更新时间

- **sessions**: 会话表（SQLite 模式位于独立文件 `data/sessions.db`；Postgres 模式复用主库）
  - `id`: TEXT, 主键，会话 ID
  - `user_id`: TEXT, 用户 ID；`username` / `role` / `is_disabled` / `is_public` / `is_default` 为登录时的快照
  - `max_age`: INTEGER, 会话时长（秒）
  - `expires_at`: INTEGER, 过期时间（毫秒时间戳）
  - `created_at` / `last_accessed_at`: TEXT, 创建与最近访问时间

**索引**:
- `idx_categories_user_id`: categories 表的 user_id 字段索引
- `idx_environments_user_id`: environments 表的 user_id 字段索引
- `idx_sites_category_id`: sites 表的 category_id 字段索引
- `idx_sites_user_id`: sites 表的 user_id 字段索引
- `idx_site_urls_site_id`: site_urls 表的 site_id 字段索引
- `idx_site_urls_environment_id`: site_urls 表的 environment_id 字段索引
- `idx_sessions_user_id`: sessions 表的 user_id 字段索引
- `idx_sessions_expires_at`: sessions 表的 expires_at 字段索引

## 许可证

ISC

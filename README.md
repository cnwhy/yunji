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
| `DB_DRIVER` | 运行模式：`sqlite` / `postgres` / `hyperdrive` | `sqlite` | `hyperdrive` |
| `DB_TYPE` | 旧变量，仍兼容：`sqlite` / `postgres` / `supabase` | 自动推断 | `supabase` |
| `DATABASE_URL` | PostgreSQL 连接串（`postgres` 模式必填；`hyperdrive` 模式不读此项） | 无 | `postgres://postgres:pass@host:5432/postgres` |
| `DB_FILE_PATH` | SQLite 主库文件路径 | `data/navigation.db` | `/app/data/navigation.db` |
| `SESSION_DB_FILE_PATH` | SQLite 会话库文件路径 | `data/sessions.db` | `/app/data/sessions.db` |
| `PG_MAX_CONNECTIONS` | PostgreSQL 连接池大小（`postgres` 模式） | `10` | `20` |
| `PG_PREPARE` | 是否启用预处理语句（`postgres` 模式） | `true` | `false` |

`DB_DRIVER` 的三种取值：

- `sqlite`：本地 `better-sqlite3` 文件，**默认值**，本地开发 / Docker 零配置，行为与以往完全一致
- `postgres`：`postgres.js` 直连 PostgreSQL / Supabase，适合自建服务器、VPS、Node/Docker 部署
- `hyperdrive`：Cloudflare Workers + Hyperdrive，连接串由 `HYPERDRIVE` binding 注入，请求级连接

未设置 `DB_DRIVER` 时依次回退：`DB_TYPE` → `DATABASE_URL` 协议判断 → `sqlite`。详见 [数据库配置指南](docs/DATABASE.md)。

#### 使用 Supabase

```bash
DB_DRIVER=postgres
DATABASE_URL=postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

连接池预编译语句默认开启（Hyperdrive 也依赖此设置）。如确需在 Supavisor 事务池模式下关闭，请显式设置 `PG_PREPARE=false`——项目已不再根据端口号自动推断池化模式。接入与迁移步骤见 [docs/DATABASE.md](docs/DATABASE.md)。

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

- **system_settings**: 全局默认设置表（空间未单独配置时使用）
  - `key`: TEXT, 主键，设置项名称
  - `value`: TEXT, 设置项值
  - `updated_at`: TEXT, 更新时间

- **user_settings**: 每个空间（用户）自己的外观设置，覆盖全局默认
  - `user_id`: TEXT, 空间主人用户 ID，外键关联 users 表（级联删除）
  - `key`: TEXT, 设置项名称，与 `user_id` 组成复合主键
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

## ☁️ Cloudflare Workers 部署（Hyperdrive + R2）

本项目支持部署到 Cloudflare Workers：数据库走 **Hyperdrive（PostgreSQL）**，图标上传走 **R2**。
本地开发与 Docker 部署完全不受影响（默认仍是 `sqlite` + 本地 `data/uploads`）。

> 架构说明、限制清单与切换细节见 [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md)。

### 1. 准备外部资源

```bash
# 1) R2 桶（存储上传的图标）
npx wrangler r2 bucket create yunji

# 2) Hyperdrive 配置（指向可公网访问的 PostgreSQL / Supabase，主机名不能是 IP）
npx wrangler hyperdrive create yunji-db \
  --connection-string="postgres://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"
```

本项目已创建资源：Hyperdrive 配置 ID `449bd35b5a4046328f5c96bf66e074e4`、R2 桶 `yunji`，
均已写入 `wrangler.jsonc`。如需换库或换桶，改 `hyperdrive[0].id` 与 `r2_buckets[0].bucket_name` 即可。

### 2. 构建与部署

```bash
npm run build:cf     # 等价于 CF_WORKERS=1 + NITRO_PRESET=cloudflare_module 构建
npx wrangler deploy  # 使用仓库根目录 wrangler.jsonc 部署
```

也可 `npm run deploy:cf` 一次完成构建 + 部署。本地预览 Workers 运行时用 `npm run preview:cf`（wrangler dev）。

### 3. 关键配置说明

| 项目 | 说明 |
|------|------|
| `wrangler.jsonc` | Workers 部署配置，声明 `nodejs_compat`、`HYPERDRIVE`、`UPLOADS` binding 与 `DB_DRIVER=hyperdrive` |
| `DB_DRIVER=hyperdrive` | 数据库走 Hyperdrive binding；连接参数固定 `max: 5` / `fetch_types: false` / `prepare: true` |
| `UPLOADS`（R2） | 存在该 binding 时上传/读取自动改用 R2，无需额外环境变量 |
| 构建入口 | `scripts/build-cf.mjs`，仅此路径启用 `cloudflare_module` preset |
| 本地 / Docker | 不设置上述变量，仍为 `sqlite` + 本地 `data/uploads`，`npm run dev`、`docker compose up` 原样可用 |

### 4. Workers 环境下的已知差异

- **Session 定时清理不启动**：Workers 无常驻定时器，`setInterval` 清理任务会自动跳过，请改用 Cron Trigger 调用清理接口。
- **`.db` 全库文件备份不可用**：`/api/backup` 在 Postgres / Hyperdrive 模式下自动返回 JSON 备份，`.db` 文件仅 SQLite 模式可用。
- **WebSocket 能力受限**：`/api/icon-to-dataurl/ws` 等长连接在 Workers 上不可用，前端已按 HTTP 降级路径工作。
- **连接不能跨请求复用**：Workers 下数据库客户端按请求创建，请求结束通过 `ctx.waitUntil` 释放。

## 许可证

ISC

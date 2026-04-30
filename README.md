# 云笈 - 本地导航管理器

本地导航管理工具，使用 SQLite 数据库存储数据，无需登录即可使用。

> "云笈"取自《云笈七签》，意为收藏珍贵典籍的书箱，象征云端知识的宝库。

## 主要特性

- 🗂️ 分类管理：支持创建和管理多个分类
- 🌍 环境切换：支持多环境（开发、测试、生产等）
- 🔗 网站管理：添加、编辑、删除网站导航链接
- 🎨 主题切换：支持亮色/暗色主题
- 📱 响应式设计：支持桌面和移动端
- 💾 本地存储：使用 SQLite 数据库，数据存储在本地
- 🚀 拖拽排序：支持拖拽调整分类和网站顺序
- 📦 数据导入导出：支持备份和恢复数据

## 技术栈

- **前端框架**: Nuxt 3 (Vue 3)
- **状态管理**: Pinia
- **数据库**: SQLite (通过 better-sqlite3)
- **样式**: 原生 CSS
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
# 构建镜像
npm run docker:build

# 启动服务
npm run docker:up

# 查看日志
npm run docker:logs
```

应用将在 http://localhost:3000 运行

详细 Docker 部署说明请查看 [DOCKER.md](DOCKER.md)

## 数据库

项目使用 SQLite 数据库，数据库文件位于 `data/navigation.db`。首次运行时会自动创建数据库文件和所需的表结构。

### Docker 数据持久化

**重要**：使用 Docker 运行时，必须挂载数据卷以确保持久化存储：

```bash
# 使用 Docker Compose（推荐）- 已配置数据卷
docker compose up -d

# 或使用 docker run 命令
docker run -d \
  --name yunji \
  -p 3000:3000 \
  -v yunji-data:/app/data \  # 挂载数据卷
  ghcr.io/cnwhy/yunji:latest
```

如果不挂载数据卷，容器重启后所有数据将会丢失！

### 数据库表结构

- **categories**: 分类表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 分类名称，不能为空
  - `sort_order`: INTEGER, 排序值，默认为 0

- **environments**: 环境表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 环境名称，不能为空
  - `color`: TEXT, 环境颜色，默认为 '#3b82f6'
  - `sort_order`: INTEGER, 排序值，默认为 0

- **sites**: 网站表
  - `id`: TEXT, 主键，唯一标识符
  - `name`: TEXT, 网站名称，不能为空
  - `icon`: TEXT, 网站图标，默认为空字符串
  - `category_id`: TEXT, 所属分类 ID，可为空，外键关联 categories 表
  - `sort_order`: INTEGER, 排序值，默认为 0
  - `remark`: TEXT, 备注信息，默认为空字符串

- **site_urls**: 网站 URL 表
  - `id`: TEXT, 主键，唯一标识符
  - `site_id`: TEXT, 关联的网站 ID，不能为空，外键关联 sites 表（级联删除）
  - `environment_id`: TEXT, 关联的环境 ID，不能为空，外键关联 environments 表（级联删除）
  - `url`: TEXT, URL 地址，不能为空

**索引**:
- `idx_sites_category_id`: sites 表的 category_id 字段索引
- `idx_site_urls_site_id`: site_urls 表的 site_id 字段索引
- `idx_site_urls_environment_id`: site_urls 表的 environment_id 字段索引

## 环境变量

## 许可证

ISC

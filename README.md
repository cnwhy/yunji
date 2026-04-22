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
  - id: 主键
  - name: 分类名称
  - sort_order: 排序值

- **environments**: 环境表
  - id: 主键
  - name: 环境名称
  - color: 环境颜色
  - sort_order: 排序值

- **sites**: 网站表
  - id: 主键
  - name: 网站名称
  - icon: 网站图标
  - category_id: 所属分类 ID
  - sort_order: 排序值

- **site_urls**: 网站 URL 表
  - id: 主键
  - site_id: 关联的网站 ID
  - environment_id: 关联的环境 ID
  - url: URL 地址

## 环境变量

## 许可证

ISC

# 云笈 (Yunji) - Docker 部署指南

## 📦 构建 Docker 镜像

### 方法一：使用 Docker Compose（推荐）

```bash
# 构建镜像
npm run docker:build

# 或者直接使用 docker compose 命令
docker compose build
```

### 方法二：使用 Docker 命令

```bash
# 构建镜像并打标签
docker build -t yunji:latest .

# 指定版本标签
docker build -t yunji:1.0.0 -t yunji:latest .
```

## 🚀 运行容器

### 使用 Docker Compose（推荐）

```bash
# 启动服务（后台运行）
npm run docker:up

# 查看日志
npm run docker:logs

# 停止服务
npm run docker:down

# 重启服务
npm run docker:restart
```

### 使用 Docker 命令

```bash
# 运行容器
docker run -d \
  --name yunji-app \
  -p 3000:3000 \
  -v yunji-data:/app/data \
  -e NODE_ENV=production \
  -e NUXT_PUBLIC_SITE_URL=http://localhost:3000 \
  --restart unless-stopped \
  yunji:latest

# 查看日志
docker logs -f yunji-app

# 停止容器
docker stop yunji-app

# 删除容器
docker rm yunji-app
```

## 💾 数据持久化

应用使用 SQLite 数据库，数据存储在 `/app/data` 目录。

### Docker Compose 自动处理
docker-compose.yml 已配置命名卷 `yunji-data`，数据会自动持久化。

### 手动挂载本地目录

如果你想将数据存储到宿主机的特定目录：

```yaml
# 修改 docker-compose.yml 中的 volumes 部分
volumes:
  - ./data:/app/data
```

或者使用 Docker 命令：

```bash
docker run -d \
  --name yunji-app \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  yunji:latest
```

## 🔧 环境变量配置

创建 `.env` 文件：

```env
# 站点 URL（用于 OAuth 回调等）
NUXT_PUBLIC_SITE_URL=http://your-domain.com

# 端口（默认 3000）
PORT=3000
```

## 📊 健康检查

容器配置了健康检查，可以查看容器状态：

```bash
# 查看容器健康状态
docker inspect --format='{{.State.Health.Status}}' yunji-app

# 使用 docker compose
docker compose ps
```

## 🔄 更新应用

```bash
# 1. 拉取最新代码
git pull

# 2. 重新构建镜像
docker compose build --no-cache

# 3. 重启服务
docker compose up -d

# 4. 清理旧镜像（可选）
docker image prune -f
```

## 🐛 故障排查

### 查看容器日志

```bash
# 实时查看日志
docker compose logs -f

# 查看最近 100 行日志
docker compose logs --tail=100

# 查看特定容器的日志
docker logs yunji-app
```

### 进入容器调试

```bash
# 进入运行中的容器
docker exec -it yunji-app sh

# 查看数据目录
ls -la /app/data

# 检查数据库文件
ls -la /app/data/navigation.db
```

### 常见问题

**问题 1：端口被占用**
```bash
# 修改 docker-compose.yml 中的端口映射
ports:
  - "3001:3000"  # 将宿主机的 3001 映射到容器的 3000
```

**问题 2：权限问题**
```bash
# 确保数据目录有正确的权限
sudo chown -R 1000:1000 ./data
```

**问题 3：数据库文件不存在**
```bash
# 首次运行时会自动创建数据库
# 如果需要初始化数据，可以执行：
docker exec -it yunji-app node init-db.mjs
```

## 📝 备份和恢复

### 备份数据

```bash
# 备份数据库文件
docker cp yunji-app:/app/data/navigation.db ./backup-$(date +%Y%m%d).db

# 或者备份整个数据目录
docker cp yunji-app:/app/data ./backup-data-$(date +%Y%m%d)
```

### 恢复数据

```bash
# 停止容器
docker compose down

# 恢复数据库文件
docker cp ./backup-20240101.db yunji-app:/app/data/navigation.db

# 重新启动
docker compose up -d
```

## 🎯 生产环境建议

1. **使用 HTTPS**：在生产环境中使用反向代理（如 Nginx）提供 HTTPS
2. **定期备份**：设置定时任务备份数据库
3. **监控日志**：使用日志管理工具收集和分析日志
4. **资源限制**：在 docker-compose.yml 中设置资源限制

```yaml
# 示例：资源限制
deploy:
  resources:
    limits:
      cpus: '1'
      memory: 512M
    reservations:
      cpus: '0.5'
      memory: 256M
```

## 📚 相关命令速查

```bash
# 构建
npm run docker:build

# 启动
npm run docker:up

# 停止
npm run docker:down

# 重启
npm run docker:restart

# 查看日志
npm run docker:logs
```

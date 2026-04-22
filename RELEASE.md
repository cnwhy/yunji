# 云笈 (Yunji) - Docker 镜像发布指南

## 📦 GitHub Container Registry (GHCR)

本项目使用 GitHub Actions 自动构建并发布 Docker 镜像到 GitHub Container Registry。

### 镜像地址

```
ghcr.io/cnwhy/yunji:latest
ghcr.io/cnwhy/yunji:1.0.0
```

## 🚀 自动发布流程

### 触发条件

GitHub Actions 会在以下情况自动构建和发布镜像：

1. **推送到 master 分支**：自动构建并标记为 `latest`
2. **创建标签**（如 `v1.0.0`）：自动构建并标记对应版本
3. **Pull Request**：仅构建测试，不推送

### 镜像标签策略

- `latest` - 最新的主分支构建
- `1.0.0` - 语义化版本标签
- `1.0` - 次要版本标签
- `<commit-sha>` - 每次提交的完整 SHA

## 🔧 手动发布（本地）

如果你想在本地手动发布镜像：

### 1. 登录 GHCR

```bash
# 创建 Personal Access Token
# 访问: https://github.com/settings/tokens
# 权限: write:packages, read:packages

echo YOUR_TOKEN | docker login ghcr.io -u cnwhy --password-stdin
```

### 2. 构建镜像

```bash
docker compose build
```

### 3. 打标签

```bash
# 最新版本
docker tag links-local-yunji:latest ghcr.io/cnwhy/yunji:latest

# 指定版本
docker tag links-local-yunji:latest ghcr.io/cnwhy/yunji:1.0.0
```

### 4. 推送镜像

```bash
docker push ghcr.io/cnwhy/yunji:latest
docker push ghcr.io/cnwhy/yunji:1.0.0
```

## 📥 使用发布的镜像

### 拉取镜像

```bash
docker pull ghcr.io/cnwhy/yunji:latest
```

### 运行容器

**重要**：必须挂载数据卷以持久化存储 SQLite 数据库！

```bash
docker run -d \
  --name yunji \
  -p 3000:3000 \
  -v yunji-data:/app/data \
  -e NODE_ENV=production \
  ghcr.io/cnwhy/yunji:latest
```

如果不挂载数据卷，容器重启后所有数据将会丢失！

### 使用 Docker Compose

创建 `docker-compose.yml`：

```yaml
version: '3.8'

services:
  yunji:
    image: ghcr.io/cnwhy/yunji:latest
    container_name: yunji-app
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - NUXT_PUBLIC_SITE_URL=${NUXT_PUBLIC_SITE_URL:-http://localhost:3000}
    volumes:
      - yunji-data:/app/data
    restart: unless-stopped

volumes:
  yunji-data:
    driver: local
```

然后运行：

```bash
docker compose up -d
```

## 🔐 私有镜像访问

如果镜像仓库是私有的，需要认证：

### Docker CLI

```bash
echo YOUR_TOKEN | docker login ghcr.io -u cnwhy --password-stdin
docker pull ghcr.io/cnwhy/yunji:latest
```

### Kubernetes Secret

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: ghcr-secret
type: kubernetes.io/dockerconfigjson
data:
  .dockerconfigjson: <base64-encoded-docker-config>
```

## 📊 查看镜像信息

访问：https://github.com/cnwhy/yunji/pkgs/container/yunji

可以看到：
- 所有版本的镜像
- 下载次数统计
- 镜像大小
- 构建时间

## 🛠️ 故障排查

### 问题 1: 登录失败

```bash
# 确保 token 有正确的权限
# 重新生成 token: https://github.com/settings/tokens
```

### 问题 2: 推送被拒绝

```bash
# 检查是否有 write:packages 权限
# 确认用户名正确（区分大小写）
```

### 问题 3: 拉取失败

```bash
# 如果是私有仓库，需要先登录
docker login ghcr.io -u cnwhy
```

## 📝 最佳实践

1. **使用语义化版本**：`v1.0.0`, `v1.1.0`, `v2.0.0`
2. **保留 latest 标签**：方便快速部署最新版本
3. **定期清理旧镜像**：节省存储空间
4. **使用多架构构建**：支持 amd64 和 arm64

## 🔗 相关链接

- [GitHub Container Registry 文档](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Docker 官方文档](https://docs.docker.com/)
- [项目仓库](https://github.com/cnwhy/yunji)

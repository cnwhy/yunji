# 云笈 (Yunji) - Docker 快速部署脚本

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  云笈 (Yunji) - Docker 部署工具" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 检查 Docker 是否安装
try {
    $dockerVersion = docker --version
    Write-Host "✓ Docker 已安装: $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ 错误: 未检测到 Docker" -ForegroundColor Red
    Write-Host ""
    Write-Host "请先安装 Docker Desktop:" -ForegroundColor Yellow
    Write-Host "https://www.docker.com/products/docker-desktop" -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

# 检查 Docker Compose
try {
    $composeVersion = docker compose version
    Write-Host "✓ Docker Compose 已安装" -ForegroundColor Green
} catch {
    Write-Host "✗ 错误: 未检测到 Docker Compose" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "请选择操作:" -ForegroundColor Cyan
Write-Host "1. 构建镜像" -ForegroundColor White
Write-Host "2. 启动服务" -ForegroundColor White
Write-Host "3. 停止服务" -ForegroundColor White
Write-Host "4. 重启服务" -ForegroundColor White
Write-Host "5. 查看日志" -ForegroundColor White
Write-Host "6. 查看状态" -ForegroundColor White
Write-Host "7. 清理资源" -ForegroundColor White
Write-Host "0. 退出" -ForegroundColor White
Write-Host ""

$choice = Read-Host "请输入选项 (0-7)"

switch ($choice) {
    "1" {
        Write-Host ""
        Write-Host "正在构建 Docker 镜像..." -ForegroundColor Yellow
        docker compose build
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ 镜像构建成功!" -ForegroundColor Green
        } else {
            Write-Host "✗ 镜像构建失败" -ForegroundColor Red
        }
    }
    "2" {
        Write-Host ""
        Write-Host "正在启动服务..." -ForegroundColor Yellow
        docker compose up -d
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ 服务已启动!" -ForegroundColor Green
            Write-Host "访问地址: http://localhost:3000" -ForegroundColor Cyan
        } else {
            Write-Host "✗ 服务启动失败" -ForegroundColor Red
        }
    }
    "3" {
        Write-Host ""
        Write-Host "正在停止服务..." -ForegroundColor Yellow
        docker compose down
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ 服务已停止" -ForegroundColor Green
        } else {
            Write-Host "✗ 服务停止失败" -ForegroundColor Red
        }
    }
    "4" {
        Write-Host ""
        Write-Host "正在重启服务..." -ForegroundColor Yellow
        docker compose restart
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ 服务已重启" -ForegroundColor Green
        } else {
            Write-Host "✗ 服务重启失败" -ForegroundColor Red
        }
    }
    "5" {
        Write-Host ""
        Write-Host "查看日志 (按 Ctrl+C 退出)..." -ForegroundColor Yellow
        docker compose logs -f
    }
    "6" {
        Write-Host ""
        Write-Host "服务状态:" -ForegroundColor Cyan
        docker compose ps
    }
    "7" {
        Write-Host ""
        Write-Host "警告: 这将删除所有容器和镜像!" -ForegroundColor Red
        $confirm = Read-Host "确定要继续吗? (y/n)"
        if ($confirm -eq "y" -or $confirm -eq "Y") {
            Write-Host "正在清理资源..." -ForegroundColor Yellow
            docker compose down -v --rmi all
            Write-Host "✓ 清理完成" -ForegroundColor Green
        } else {
            Write-Host "已取消" -ForegroundColor Yellow
        }
    }
    "0" {
        Write-Host "再见!" -ForegroundColor Cyan
        exit 0
    }
    default {
        Write-Host "无效的选项" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "按任意键退出..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

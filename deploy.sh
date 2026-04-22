#!/bin/bash

# 云笈 (Yunji) - Docker 快速部署脚本

echo "========================================"
echo "  云笈 (Yunji) - Docker 部署工具"
echo "========================================"
echo ""

# 检查 Docker 是否安装
if ! command -v docker &> /dev/null; then
    echo "✗ 错误: 未检测到 Docker"
    echo ""
    echo "请先安装 Docker:"
    echo "https://docs.docker.com/get-docker/"
    exit 1
fi

echo "✓ Docker 已安装: $(docker --version)"

# 检查 Docker Compose
if ! docker compose version &> /dev/null; then
    echo "✗ 错误: 未检测到 Docker Compose"
    exit 1
fi

echo "✓ Docker Compose 已安装"
echo ""

echo "请选择操作:"
echo "1. 构建镜像"
echo "2. 启动服务"
echo "3. 停止服务"
echo "4. 重启服务"
echo "5. 查看日志"
echo "6. 查看状态"
echo "7. 清理资源"
echo "0. 退出"
echo ""

read -p "请输入选项 (0-7): " choice

case $choice in
    1)
        echo ""
        echo "正在构建 Docker 镜像..."
        docker compose build
        if [ $? -eq 0 ]; then
            echo "✓ 镜像构建成功!"
        else
            echo "✗ 镜像构建失败"
        fi
        ;;
    2)
        echo ""
        echo "正在启动服务..."
        docker compose up -d
        if [ $? -eq 0 ]; then
            echo "✓ 服务已启动!"
            echo "访问地址: http://localhost:3000"
        else
            echo "✗ 服务启动失败"
        fi
        ;;
    3)
        echo ""
        echo "正在停止服务..."
        docker compose down
        if [ $? -eq 0 ]; then
            echo "✓ 服务已停止"
        else
            echo "✗ 服务停止失败"
        fi
        ;;
    4)
        echo ""
        echo "正在重启服务..."
        docker compose restart
        if [ $? -eq 0 ]; then
            echo "✓ 服务已重启"
        else
            echo "✗ 服务重启失败"
        fi
        ;;
    5)
        echo ""
        echo "查看日志 (按 Ctrl+C 退出)..."
        docker compose logs -f
        ;;
    6)
        echo ""
        echo "服务状态:"
        docker compose ps
        ;;
    7)
        echo ""
        echo "警告: 这将删除所有容器和镜像!"
        read -p "确定要继续吗? (y/n): " confirm
        if [ "$confirm" = "y" ] || [ "$confirm" = "Y" ]; then
            echo "正在清理资源..."
            docker compose down -v --rmi all
            echo "✓ 清理完成"
        else
            echo "已取消"
        fi
        ;;
    0)
        echo "再见!"
        exit 0
        ;;
    *)
        echo "无效的选项"
        ;;
esac

echo ""
read -p "按回车键退出..."

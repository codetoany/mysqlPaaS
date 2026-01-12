#!/bin/bash

# MySQL DBaaS 平台初始化脚本
# 预先下载所需的 Docker 镜像，避免创建实例时等待

echo "=== MySQL DBaaS Platform 初始化脚本 ==="
echo ""

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker 未安装，请先安装 Docker"
    exit 1
fi

echo "✅ Docker 环境检查通过"
echo ""

# 需要下载的镜像列表
IMAGES=(
    # 基础服务镜像
    "postgres:15-alpine"
    "redis:7-alpine"
    "nginx:alpine"
    "golang:1.24-alpine"
    "alpine:latest"
    # MySQL 镜像（用于创建数据库实例）
    "mysql:5.7"
    "mysql:8.0"
    "mysql:8.4"
)

echo "📦 需要下载的镜像列表："
for img in "${IMAGES[@]}"; do
    echo "   - $img"
done
echo ""

# 下载镜像
TOTAL=${#IMAGES[@]}
COUNT=0
FAILED=()

for img in "${IMAGES[@]}"; do
    COUNT=$((COUNT + 1))
    echo "[$COUNT/$TOTAL] 正在下载: $img"
    
    if docker pull "$img" 2>&1 | tail -1; then
        echo "✅ $img 下载完成"
    else
        echo "❌ $img 下载失败"
        FAILED+=("$img")
    fi
    echo ""
done

# 显示结果
echo "=== 下载完成 ==="
echo ""

if [ ${#FAILED[@]} -eq 0 ]; then
    echo "✅ 所有镜像下载成功！"
else
    echo "⚠️  以下镜像下载失败："
    for img in "${FAILED[@]}"; do
        echo "   - $img"
    done
    echo ""
    echo "💡 提示: 如果下载失败，请检查网络或配置 Docker 镜像加速器"
    echo "   配置方法: 编辑 /etc/docker/daemon.json 添加 registry-mirrors"
fi

echo ""
echo "📊 当前已下载的镜像："
docker images --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}" | grep -E "(mysql|postgres|redis|nginx|golang|alpine)"

echo ""
echo "💡 下一步: 运行 ./start.sh 启动平台"
echo ""

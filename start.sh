#!/bin/bash

# MySQL DBaaS 平台一键启动脚本

print_usage() {
    echo "用法: ./start.sh [选项]"
    echo ""
    echo "选项:"
    echo "  -p, --public-ip <IP>      公网IP地址（公网部署时必填）"
    echo "  -f, --frontend-port <端口> 前端端口（默认: 80，公网建议: 8098）"
    echo "  -b, --backend-port <端口>  后端端口（默认: 8080，公网建议: 8099）"
    echo "  -h, --help                显示帮助信息"
    echo ""
    echo "示例:"
    echo "  内网部署: ./start.sh"
    echo "  公网部署: ./start.sh -p 36.212.36.167 -f 8098 -b 8099"
    echo ""
}

# 默认配置
PUBLIC_IP=""
FRONTEND_PORT=80
BACKEND_PORT=8080

# 解析命令行参数
while [[ $# -gt 0 ]]; do
    case $1 in
        -p|--public-ip)
            PUBLIC_IP="$2"
            shift 2
            ;;
        -f|--frontend-port)
            FRONTEND_PORT="$2"
            shift 2
            ;;
        -b|--backend-port)
            BACKEND_PORT="$2"
            shift 2
            ;;
        -h|--help)
            print_usage
            exit 0
            ;;
        *)
            echo "未知参数: $1"
            print_usage
            exit 1
            ;;
    esac
done

echo "=== MySQL DBaaS Platform 启动脚本 ==="
echo ""

# 检查Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker未安装，请先安装Docker"
    exit 1
fi

# 检查Docker Compose
if docker compose version &> /dev/null; then
    DOCKER_COMPOSE="docker compose"
elif command -v docker-compose &> /dev/null; then
    DOCKER_COMPOSE="docker-compose"
else
    echo "❌ Docker Compose未安装，请先安装Docker Compose"
    exit 1
fi

echo "✅ Docker环境检查通过"
echo ""

# 预下载所需镜像
pull_images() {
    echo "📦 检查并下载所需镜像..."
    
    IMAGES=(
        "postgres:15-alpine"
        "redis:7-alpine"
        "mysql:5.7"
        "mysql:8.0"
        "mysql:8.4"
    )
    
    for img in "${IMAGES[@]}"; do
        if docker image inspect "$img" &>/dev/null; then
            echo "   ✓ $img 已存在"
        else
            echo "   ↓ 正在下载 $img ..."
            docker pull "$img" --quiet
        fi
    done
    echo ""
}

# 执行镜像预下载
pull_images

# 自动检测宿主机IP
detect_host_ip() {
    DEFAULT_IP=$(ip route get 1.1.1.1 2>/dev/null | grep -oP 'src \K[\d.]+' | head -1)
    if [ -n "$DEFAULT_IP" ]; then
        echo "$DEFAULT_IP"
        return
    fi
    
    LOCAL_IP=$(ip -4 addr show | grep -oP '(?<=inet\s)\d+(\.\d+){3}' | grep -v '^127\.' | grep -v '^172\.17\.' | head -1)
    if [ -n "$LOCAL_IP" ]; then
        echo "$LOCAL_IP"
        return
    fi
    
    echo "127.0.0.1"
}

# 设置HOST_IP
INTERNAL_IP=$(detect_host_ip)
if [ -n "$PUBLIC_IP" ]; then
    export HOST_IP="$PUBLIC_IP"
    DEPLOY_MODE="公网"
else
    export HOST_IP="$INTERNAL_IP"
    DEPLOY_MODE="内网"
fi

echo "📍 部署模式: $DEPLOY_MODE"
echo "📍 内网IP: $INTERNAL_IP"
if [ -n "$PUBLIC_IP" ]; then
    echo "📍 公网IP: $PUBLIC_IP"
fi
echo "📍 前端端口: $FRONTEND_PORT"
echo "📍 后端端口: $BACKEND_PORT"
echo ""

# 动态生成 docker-compose.override.yml
cat > docker-compose.override.yml << EOF
services:
  backend:
    environment:
      SERVER_PORT: ${BACKEND_PORT}
    ports:
      - "${BACKEND_PORT}:${BACKEND_PORT}"
  frontend:
    ports:
      - "${FRONTEND_PORT}:80"
EOF

# 动态生成 nginx 配置
cat > dbpaas/nginx.conf << EOF
server {
    listen 80;
    server_name localhost;

    location / {
        root /usr/share/nginx/html;
        try_files \$uri \$uri/ /index.html;
        index index.html;
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }

    location /api/ {
        proxy_pass http://backend:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    location ~* \.(jpg|jpeg|png|gif|ico|css|js|svg|woff|woff2|ttf|eot)$ {
        root /usr/share/nginx/html;
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript application/javascript application/xml+rss application/json;
}
EOF

echo "🚀 启动Docker服务..."
$DOCKER_COMPOSE down 2>/dev/null
$DOCKER_COMPOSE up -d --build

echo ""
echo "⏳ 等待服务启动..."

# 等待数据库就绪
MAX_RETRIES=12
COUNT=0
while [ $COUNT -lt $MAX_RETRIES ]; do
    if docker exec dbaas-postgres pg_isready -U dbaas &>/dev/null; then
        echo "✅ 数据库已就绪"
        break
    fi
    echo "⏳ 等待数据库启动 ($(($COUNT + 1))/$MAX_RETRIES)..."
    sleep 3
    COUNT=$(($COUNT + 1))
done

# 执行数据库迁移
echo "� 执行数据库迁移..."
if [ -f "backend/migrations/001_create_replication_tables.sql" ]; then
    docker exec -i dbaas-postgres psql -U dbaas -d dbaas < backend/migrations/001_create_replication_tables.sql 2>/dev/null
    echo "✅ 数据库迁移完成"
fi

# 检查后端健康状态
COUNT=0
while [ $COUNT -lt $MAX_RETRIES ]; do
    if curl -s http://localhost:${BACKEND_PORT}/health | grep -q "status"; then
        echo "✅ 后端服务已就绪"
        break
    fi
    echo "⏳ 等待后端响应 ($(($COUNT + 1))/$MAX_RETRIES)..."
    sleep 5
    COUNT=$(($COUNT + 1))
done

if [ $COUNT -eq $MAX_RETRIES ]; then
    echo "⚠️  服务启动时间较长，请使用 'docker compose logs' 检查"
fi

echo ""
echo "📊 当前容器状态："
$DOCKER_COMPOSE ps

echo ""
echo "=== 平台信息 ==="
echo "📍 访问地址:"
if [ "$FRONTEND_PORT" = "80" ]; then
    echo "   前端: http://$HOST_IP"
else
    echo "   前端: http://$HOST_IP:$FRONTEND_PORT"
fi
echo "   后端API: http://$HOST_IP:$BACKEND_PORT"

if [ -n "$PUBLIC_IP" ]; then
    echo ""
    echo "📍 内网地址:"
    if [ "$FRONTEND_PORT" = "80" ]; then
        echo "   前端: http://$INTERNAL_IP"
    else
        echo "   前端: http://$INTERNAL_IP:$FRONTEND_PORT"
    fi
    echo "   后端API: http://$INTERNAL_IP:$BACKEND_PORT"
fi

echo ""
echo "🔐 默认登录凭据:"
echo "   管理员: admin / admin123"
echo "   用户:   user / user123"
echo ""
echo "📝 常用命令:"
echo "   查看日志: $DOCKER_COMPOSE logs -f"
echo "   重启服务: $DOCKER_COMPOSE restart"
echo "   停止服务: $DOCKER_COMPOSE down"
echo ""

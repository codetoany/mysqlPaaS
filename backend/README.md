# MySQL DBaaS 平台 - Go后端

基于Go语言实现的MySQL数据库即服务(DBaaS)平台后端API服务。

## 技术栈

- **Go 1.22+** - 核心编程语言
- **Gin** - Web框架
- **GORM** - ORM框架
- **PostgreSQL** - 元数据存储
- **Redis** - 缓存
- **JWT** - 认证
- **Docker** - 容器化部署

## 项目结构

```
backend/
├── cmd/server/          # 主程序入口
├── internal/            # 内部包
│   ├── config/          # 配置管理
│   ├── database/        # 数据库连接
│   ├── middleware/      # 中间件
│   ├── models/          # 数据模型
│   ├── handlers/        # API处理器
│   └── router/          # 路由配置
├── pkg/                 # 公共包
│   └── response/        # 响应格式
├── Dockerfile           # Docker构建文件
└── go.mod               # Go模块定义
```

## 快速开始

### 本地开发

1. **安装依赖**
```bash
cd backend
go mod download
```

2. **运行服务**
```bash
go run cmd/server/main.go
```

服务将在 `http://localhost:8080` 启动

### Docker部署

在项目根目录执行：

```bash
docker-compose up -d
```

这将启动以下服务：
- PostgreSQL (端口5432)
- Redis (端口6379)
- Backend API (端口8080)
- Frontend + Nginx (端口80)

## API文档

API基础路径：`/api/v1`

### 默认账号

系统会自动创建以下测试账号：

- **管理员**: username=`admin`, password=`admin123`
- **普通用户**: username=`user`, password=`user123`

### 主要接口

- `POST /api/v1/auth/login` - 用户登录
- `GET /api/v1/auth/me` - 获取当前用户
- `GET /api/v1/instances` - 获取实例列表
- `POST /api/v1/instances` - 创建实例
- `GET /api/v1/dashboard/overview` - 仪表盘概览

完整API文档请参考 `../dbpaas/API_DOCUMENTATION.md`

## 环境变量

在 `.env` 文件中配置：

```env
SERVER_PORT=8080
DB_HOST=localhost
DB_PORT=5432
DB_USER=dbaas
DB_PASSWORD=dbaas123
DB_NAME=dbaas
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your-secret-key
```

## 开发指南

### 添加新的API接口

1. 在 `internal/models/` 创建数据模型
2. 在 `internal/handlers/` 创建处理器
3. 在 `internal/router/router.go` 注册路由

### 数据库迁移

GORM会自动迁移数据库表结构。手动迁移：

```go
database.DB.AutoMigrate(&models.YourModel{})
```

## 测试

```bash
# 运行所有测试
go test ./...

# 运行特定包测试
go test ./internal/handlers

# 查看覆盖率
go test -cover ./...
```

## 健康检查

```bash
curl http://localhost:8080/health
```

## 许可证

MIT License

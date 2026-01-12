<<<<<<< HEAD
# MySQL DBaaS 平台

全栈MySQL数据库即服务(DBaaS)平台，提供MySQL实例管理、监控、备份等企业级功能。

## 项目架构

```
.
├── backend/              # Go后端服务
│   ├── cmd/server/       # 主程序入口
│   ├── internal/         # 内部包
│   └── pkg/              # 公共包
├── dbpaas/               # React前端
│   └── src/              # 源代码
├── docker-compose.yml    # Docker编排配置
├── nginx.conf            # Nginx配置
└── start.sh              # 一键启动脚本
```

## 技术栈

### 后端
- **Go 1.22** - 核心语言
- **Gin** - Web框架
- **GORM** - ORM
- **PostgreSQL** - 数据库
- **JWT** - 认证

### 前端
- **React 18** - UI框架
- **TypeScript** - 类型系统
- **Vite** - 构建工具
- **Tailwind CSS** - 样式框架

### 部署
- **Docker** - 容器化
- **Docker Compose** - 服务编排
- **Nginx** - 反向代理

## 快速开始

### 方式一：Docker一键启动（推荐）

```bash
# 赋予执行权限
chmod +x start.sh

# 运行启动脚本
./start.sh
```

启动后访问：
- 前端界面: http://localhost
- 后端API: http://localhost:8080
- API文档: 见 `dbpaas/API_DOCUMENTATION.md`

### 方式二：手动启动

#### 1. 启动数据库

```bash
docker-compose up -d postgres redis
```

#### 2. 启动后端

```bash
cd backend
go run cmd/server/main.go
```

#### 3. 启动前端

```bash
cd dbpaas
pnpm install
pnpm run dev
```

## 默认账号

系统预置以下测试账号：

| 用户名 | 密码 | 角色 |
|--------|------|------|
| admin  | admin123 | 管理员 |
| user   | user123  | 普通用户 |

## 功能模块

### 已实现功能 ✅

1. ✅ 用户认证与授权
2. ✅ 实例管理（CRUD） 3. ✅ 备份管理
4. ✅ 用户和组管理
5. ✅ 监控中心
6. ✅ SQL工作台
7. ✅ 审计日志
8. ✅ 系统配置
9. ✅ 通知管理
10. ✅ 仪表盘统计
11. ✅ 性能分析
12. ✅ 组资源分析

### API接口

共47个RESTful API接口，具体请参考 `dbpaas/API_DOCUMENTATION.md`

## Docker服务

### 服务列表

| 服务 | 端口 | 说明 |
|------|------|------|
| frontend | 80 | React前端 + Nginx |
| backend | 8080 | Go API服务 |
| postgres | 5432 | PostgreSQL数据库 |
| redis | 6379 | Redis缓存 |

### 常用命令

```bash
# 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f backend

# 重启服务
docker-compose restart backend

# 停止所有服务
docker-compose down

# 清理所有数据（危险）
docker-compose down -v
```

## 开发指南

### 后端开发

参见 `backend/README.md`

### 前端开发

参见 `dbpaas/README.md`

### API文档

完整API文档：`dbpaas/API_DOCUMENTATION.md`

## 环境变量

在 `backend/.env` 中配置：

```env
# 服务器
SERVER_PORT=8080
GIN_MODE=debug

# 数据库
DB_HOST=localhost
DB_PORT=5432
DB_USER=dbaas
DB_PASSWORD=dbaas123
DB_NAME=dbaas

# JWT
JWT_SECRET=your-secret-key
```

## 项目特点

- ✅ **前后端分离**: React + Go完全解耦
- ✅ **容器化部署**: Docker Compose一键启动
- ✅ **RESTful API**: 标准化API设计
- ✅ **JWT认证**: 无状态用户认证
- ✅ **RBAC权限**: 基于角色的访问控制
- ✅ **审计日志**: 完整的操作审计
- ✅ **实时监控**: MySQL实例监控
- ✅ **自动迁移**: GORM自动数据库迁移

## 常见问题

### 1. 前端无法连接后端？

检查Nginx配置中的代理设置，确保 `/api/` 正确代理到 `backend:8080`

### 2. 数据库连接失败？

确保PostgreSQL容器已启动：`docker-compose ps postgres`

### 3. 编译失败？

检查Go版本：`go version` (需要1.22+)

## 许可证

MIT License

## 联系方式

- 项目文档: 见各目录下的README
- API文档: `dbpaas/API_DOCUMENTATION.md`
=======
# mysql-dbpaas
mysql数据库简易版paas平台
>>>>>>> 48709921967a4fbb47665cfe0693189fe25b3ab2

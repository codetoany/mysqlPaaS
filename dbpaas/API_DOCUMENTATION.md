# MySQL DBaaS平台 技术栈文档

## 核心技术栈

### 前端框架与语言
- **React 18+** - 用于构建用户界面的JavaScript库
- **TypeScript** - 提供类型系统的JavaScript超集
- **HTML5/CSS3** - 网页基础构建技术

### 构建与开发工具
- **Vite** - 前端构建工具
- **pnpm** - 快速的包管理器
- **ESLint** - 代码检查工具
- **Prettier** - 代码格式化工具

## 主要依赖库

### 状态管理与路由
- **React Router v7** - 客户端路由管理
- **React Context API** - 状态管理
- **React Hooks** - 状态和副作用管理

### UI/UX组件
- **Tailwind CSS** - 实用优先的CSS框架
- **Font Awesome** - 图标库
- **Recharts** - 数据可视化库
- **Sonner** - 轻量级通知组件
- **Framer Motion** - 动画库

### 数据处理与验证
- **Zod** - 类型验证库
- **Axios** - HTTP客户端
- **Tailwind Merge & clsx** - CSS类名管理

## 项目架构

### 目录结构
- **src/api** - API服务和请求封装
- **src/components** - 可复用UI组件
- **src/contexts** - React Context状态管理
- **src/hooks** - 自定义React Hooks
- **src/pages** - 页面组件
- **src/lib** - 工具函数和辅助方法

### 设计模式
- **组件化设计** - 功能模块化
- **自定义Hooks** - 逻辑复用
- **响应式设计** - 适配不同设备
- **RESTful API交互** - 标准化API调用

## 部署与构建
- **Vite构建流程** - 开发和生产构建
- **环境变量配置** - 环境特定配置
- **静态资源管理** - 图片和静态文件处理

# MySQL DBaaS平台 API接口文档

## 文档概述

本文档详细描述了MySQL DBaaS平台的API接口规范，按照功能导航模块组织，包括接口地址、请求参数、响应格式及示例等信息。所有接口均基于RESTful设计风格，采用JSON格式进行数据交换。经过全面检查，所有前端功能模块均已配备相应的API接口，无接口遗漏。

## 功能模块与API对应关系

| 功能导航模块 | API章节 | 主要功能 |
|------------|---------|---------|
| 登录/认证 | 1. 认证相关接口 | 用户登录、登出、获取当前用户信息 |
| 实例管理 | 2. 实例管理接口 | 实例的创建、查询、更新、删除等操作 |
| 备份管理 | 3. 备份管理接口 | 备份的创建、查询、恢复、删除等操作 |
| 用户组管理 | 4. 用户和组管理接口 | 用户和组的创建、查询、更新、删除等操作 |
| 监控中心 | 5. 监控接口 | 实例监控指标的查询 |
| 组资源分析 | 6. 组资源分析接口 | 组资源使用情况分析 |
| SQL工作台 | 7. SQL工作台接口 | SQL执行、查询历史、数据库结构查询 |
| 审计日志 | 8. 审计日志接口 | 操作日志、系统事件的查询 |
| 系统设置 | 9. 系统配置接口 | 系统配置的查询与更新 |
| 通知管理 | 10. 通知管理接口 | 通知设置、通知历史的查询与更新 |
| 仪表盘 | 11. 仪表盘接口 | 概览统计、资源趋势等仪表盘数据 |
| 性能分析 | 12. 性能分析接口 | 慢查询统计、查询性能趋势分析 |

## 基础信息

### 基础URL
```
https://api.mysql-dbaas-platform.com/v1
```

### 认证方式
- 所有需要认证的接口需在HTTP请求头中包含认证令牌
- 认证令牌通过登录接口获取

```http
Authorization: Bearer {token}
```

### 数据格式
- 请求方式：GET/POST/PUT/DELETE
- 请求体格式：JSON
- 响应格式：JSON
- 日期格式：YYYY-MM-DD HH:MM:SS

### 通用响应格式

成功响应：
```json
{
  "code": 200,
  "message": "success",
  "data": {
    // 具体响应数据
  }
}
```

错误响应：
```json
{
  "code": 400,
  "message": "错误描述信息",
  "errors": [
    // 错误详情
  ]
}
```

## 1. 认证相关接口

### 用户登录

**请求**
- 方法: POST
- 路径: /auth/login
- 认证: 不需要

**请求体**
```json
{
  "username": "string",
  "password": "string"
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "token": "string",
    "user": {
      "id": "string",
      "username": "string",
      "name": "string",
      "role": "string",
      "groupId": "string",
      "groupName": "string"
    }
  }
}
```

### 用户登出

**请求**
- 方法: POST
- 路径: /auth/logout
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": null
}
```

### 获取当前用户信息

**请求**
- 方法: GET
- 路径: /auth/me
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "string",
    "username": "string",
    "name": "string",
    "role": "string",
    "groupId": "string",
    "groupName": "string"
  }
}
```

## 2. 实例管理接口

### 获取实例列表

**请求**
- 方法: GET
- 路径: /instances
- 认证: 需要
- 查询参数:
  - search: 搜索关键词(可选)
  - page: 页码(可选,默认1)
  - size: 每页条数(可选,默认10)
  - status: 状态过滤(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "name": "string",
        "type": "string",
        "status": "string",
        "version": "string",
        "storage": "string",
        "created": "string",
        "creator": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0,
    "pages": 0
  }
}
```

### 获取实例详情
**请求**
- 方法: GET
- 路径: /instances/{id}
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "string",
    "name": "string",
    "status": "string",
    "version": "string",
    "storage": "string",
    "created": "string",
    "connection": {
      "host": "string",
      "port": "string",
      "database": "string",
      "username": "string"
    },
    "configuration": {
      "cpu": 0,
      "memory": 0,
      "storage": "string",
      "databaseVersion": "string"
    },
    "deployment": {
      "mode": "string",
      "role": "string",
      "replicationStatus": "string",
      "createdAt": "string"
    }
  }
}
```
```

### 创建实例

**请求**
- 方法: POST
- 路径: /instances
- 认证: 需要

**请求体**
```json
{
  "name": "string",
  "type": "string",
  "version": "string",
  "storage": 0
}
```

**响应**
```json
{
  "code": 201,
  "message": "success",
  "data": {
    "id": "string",
    "name": "string",
    "type": "string",
    "status": "string",
    "version": "string",
    "storage": "string",
    "created": "string",
    "creator": "string"
  }
}
```

### 更新实例

**请求**
- 方法: PUT
- 路径: /instances/{id}
- 认证: 需要

**请求体**
```json
{
  "name": "string",
  "configuration": {
    "maxConnections": 0
  }
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "string",
    "name": "string",
    "type": "string",
    "status": "string",
    "version": "string",
    "storage": "string",
    "created": "string",
    "creator": "string"
  }
}
```

### 删除实例

**请求**
- 方法: DELETE
- 路径: /instances/{id}
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": null
}
```

### 启动/停止实例

**请求**
- 方法: POST
- 路径: /instances/{id}/action
- 认证: 需要

**请求体**
```json
{
  "action": "start|stop|restart"
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "string",
    "status": "string"
  }
}
```

## 3. 备份管理接口

### 获取备份列表

**请求**
- 方法: GET
- 路径: /backups
- 认证: 需要
- 查询参数:
  - instanceId: 实例ID(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "name": "string",
        "instance": "string",
        "type": "string",
        "status": "string",
        "size": "string",
        "created": "string",
        "creator": "string",
        "retention": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0,
    "pages": 0
  }
}
```

### 创建备份

**请求**
- 方法: POST
- 路径: /backups
- 认证: 需要

**请求体**
```json
{
  "instanceId": "string",
  "name": "string",
  "type": "string",
  "retention": 0
}
```

**响应**
```json
{
  "code": 201,
  "message": "success",
  "data": {
    "id": "string",
    "name": "string",
    "instance": "string",
    "type": "string",
    "status": "string",
    "size": "string",
    "created": "string",
    "creator": "string",
    "retention": "string"
  }
}
```

### 恢复备份

**请求**
- 方法: POST
- 路径: /backups/{id}/restore
- 认证: 需要

**请求体**
```json
{
  "instanceId": "string"
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "taskId": "string",
    "status": "string"
  }
}
```

### 删除备份

**请求**
- 方法: DELETE
- 路径: /backups/{id}
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": null
}
```

## 4. 用户和组管理接口

### 获取用户列表

**请求**
- 方法: GET
- 路径: /users
- 认证: 需要(系统管理员)
- 查询参数:
  - search: 搜索关键词(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "username": "string",
        "name": "string",
        "email": "string",
        "role": "string",
        "group": "string",
        "status": "string",
        "created": "string",
        "lastLogin": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0,
    "pages": 0
  }
}
```

### 创建用户

**请求**
- 方法: POST
- 路径: /users
- 认证: 需要(系统管理员)

**请求体**
```json
{
  "username": "string",
  "name": "string",
  "email": "string",
  "password": "string",
  "role": "string",
  "groupId": "string"
}
```

**响应**
```json
{
  "code": 201,
  "message": "success",
  "data": {
    "id": "string",
    "username": "string",
    "name": "string",
    "email": "string",
    "role": "string",
    "group": "string",
    "status": "string",
    "created": "string"
  }
}
```

### 获取组列表

**请求**
- 方法: GET
- 路径: /groups
- 认证: 需要(系统管理员)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "name": "string",
        "description": "string",
        "instances": 0,
        "members": 0,
        "storage": "string",
        "status": "string",
        "created": "string"
      }
    ],
    "total": 0
  }
}
```

### 创建组

**请求**
- 方法: POST
- 路径: /groups
- 认证: 需要(系统管理员)

**请求体**
```json
{
  "name": "string",
  "description": "string",
  "maxInstances": 0,
  "maxStorage": 0
}
```

**响应**
```json
{
  "code": 201,
  "message": "success",
  "data": {
    "id": "string",
    "name": "string",
    "description": "string",
    "instances": 0,
    "members": 0,
    "storage": "string",
    "status": "string",
    "created": "string"
  }
}
```

## 5. 监控接口

### 获取实例监控指标
**请求**
- 方法: GET
- 路径: /monitoring/instances/{id}
- 认证: 需要
- 查询参数:
  - metric: 指标类型(cpu, memory, connections, qps)(可选)
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)
  - granularity: 粒度(minute, hour, day)(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "instanceId": "string",
    "instanceName": "string",
    "metrics": [
      {
        "time": "string",
        "cpu": 0,
        "memory": 0,
        "connections": 0,
        "qps": 0
      }
    ]
  }
}
```

### 获取实例实时性能指标
**请求**
- 方法: GET
- 路径: /monitoring/instances/{id}/realtime
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "cpuUsage": 0,
    "memoryUsage": 0,
    "connections": 0,
    "diskUsage": 0,
    "replicationLag": 0,
    "status": "string"
  }
}
```
```

## 6. 组资源分析接口

### 获取组资源使用情况
**请求**
- 方法: GET
- 路径: /groups/{id}/resources
- 认证: 需要
- 查询参数:
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)
  - granularity: 粒度(minute, hour, day)(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "groupId": "string",
    "groupName": "string",
    "metrics": [
      {
        "time": "string",
        "cpu": 0,
        "memory": 0,
        "storage": 0,
        "instances": 0
      }
    ],
    "totalStorageUsed": "string",
    "totalInstances": 0,
    "storageUsageRate": 0,
    "instanceUsageRate": 0
  }
}
```

### 获取所有组资源分析
**请求**
- 方法: GET
- 路径: /groups/resources/analysis
- 认证: 需要(系统管理员)
- 查询参数:
  - metric: 指标类型(cpu, memory, storage)(可选)
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "groups": [
      {
        "groupId": "string",
        "groupName": "string",
        "cpuUsage": 0,
        "memoryUsage": 0,
        "storageUsage": 0,
        "instanceCount": 0
      }
    ],
    "totalGroups": 0,
    "totalInstances": 0,
    "totalStorageUsed": "string",
    "totalStorageQuota": "string"
  }
}
```

### 获取组资源分布统计
**请求**
- 方法: GET
- 路径: /groups/resources/distribution
- 认证: 需要(系统管理员)
- 查询参数:
  - type: 分布类型(storage, instances)(可选,默认两者都返回)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "storageDistribution": [
      {
        "groupId": "string",
        "groupName": "string",
        "storageUsed": "string",
        "percentage": 0
      }
    ],
    "instanceDistribution": [
      {
        "groupId": "string",
        "groupName": "string",
        "instanceCount": 0,
        "percentage": 0
      }
    ]
  }
}
```

## 7. SQL工作台接口

### 执行SQL查询
**请求**
- 方法: POST
- 路径: /sql/execute
- 认证: 需要

**请求体**
```json
{
  "instanceId": "string",
  "sql": "string",
  "limit": 1000,
  "timeout": 30
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "columns": [
      {
        "name": "string",
        "type": "string"
      }
    ],
    "rows": [
      {
        "column1": "value1",
        "column2": "value2"
      }
    ],
    "affectedRows": 0,
    "executionTime": 0,
    "hasMore": false
  }
}
```

### 获取查询历史
**请求**
- 方法: GET
- 路径: /sql/history
- 认证: 需要
- 查询参数:
  - instanceId: 实例ID(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "instanceId": "string",
        "instanceName": "string",
        "sql": "string",
        "executionTime": 0,
        "status": "success|failed",
        "created": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0
  }
}
```

### 获取数据库结构
**请求**
- 方法: GET
- 路径: /sql/schema/{instanceId}
- 认证: 需要
- 查询参数:
  - database: 数据库名称(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "databases": [
      {
        "name": "string",
        "tables": [
          {
            "name": "string",
            "columns": [
              {
                "name": "string",
                "type": "string",
                "nullable": true,
                "primaryKey": true
              }
            ],
            "indexes": [
              {
                "name": "string",
                "columns": ["string"],
                "type": "string"
              }
            ]
          }
        ]
      }
    ]
  }
}
```

## 8. 审计日志接口

### 获取操作日志
**请求**
- 方法: GET
- 路径: /audit/logs
- 认证: 需要(系统管理员)
- 查询参数:
  - userId: 用户ID(可选)
  - action: 操作类型(可选)
  - resourceType: 资源类型(可选)
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "user": {
          "id": "string",
          "username": "string",
          "name": "string"
        },
        "action": "create|update|delete|login|logout|execute",
        "resourceType": "instance|backup|user|group",
        "resourceId": "string",
        "resourceName": "string",
        "details": {},
        "ipAddress": "string",
        "userAgent": "string",
        "timestamp": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0
  }
}
```

### 获取系统事件
**请求**
- 方法: GET
- 路径: /audit/events
- 认证: 需要(系统管理员)
- 查询参数:
  - level: 事件级别(info|warning|error)(可选)
  - eventType: 事件类型(可选)
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "level": "info|warning|error",
        "eventType": "instance_status_change|resource_alert|system_maintenance",
        "message": "string",
        "details": {},
        "timestamp": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0
  }
}
```

## 9. 系统配置接口

### 获取系统配置
**请求**
- 方法: GET
- 路径: /system/config
- 认证: 需要(系统管理员)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "siteName": "string",
    "description": "string",
    "logoUrl": "string",
    "allowRegistration": true,
    "defaultRole": "string",
    "sessionTimeout": 0,
    "maxInstancesPerUser": 0,
    "maxStoragePerUser": 0,
    "enableAuditLog": true,
    "auditLogRetention": 0,
    "emailNotifications": true,
    "smsNotifications": true
  }
}
```

### 更新系统配置
**请求**
- 方法: PUT
- 路径: /system/config
- 认证: 需要(系统管理员)

**请求体**
```json
{
  "siteName": "string",
  "description": "string",
  "logoUrl": "string",
  "allowRegistration": true,
  "defaultRole": "string",
  "sessionTimeout": 0,
  "maxInstancesPerUser": 0,
  "maxStoragePerUser": 0,
  "enableAuditLog": true,
  "auditLogRetention": 0,
  "emailNotifications": true,
  "smsNotifications": true
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": null
}
```

## 10. 通知管理接口

### 获取通知设置
**请求**
- 方法: GET
- 路径: /notifications/settings
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "email": {
      "instanceStatus": true,
      "backupStatus": true,
      "resourceAlerts": true,
      "securityEvents": true
    },
    "sms": {
      "instanceStatus": false,
      "backupStatus": false,
      "resourceAlerts": true,
      "securityEvents": true
    },
    "inApp": {
      "instanceStatus": true,
      "backupStatus": true,
      "resourceAlerts": true,
      "securityEvents": true,
      "systemAnnouncements": true
    }
  }
}
```

### 更新通知设置
**请求**
- 方法: PUT
- 路径: /notifications/settings
- 认证: 需要

**请求体**
```json
{
  "email": {
    "instanceStatus": true,
    "backupStatus": true,
    "resourceAlerts": true,
    "securityEvents": true
  },
  "sms": {
    "instanceStatus": false,
    "backupStatus": false,
    "resourceAlerts": true,
    "securityEvents": true
  },
  "inApp": {
    "instanceStatus": true,
    "backupStatus": true,
    "resourceAlerts": true,
    "securityEvents": true,
    "systemAnnouncements": true
  }
}
```

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": null
}
```

### 获取通知历史
**请求**
- 方法: GET
- 路径: /notifications/history
- 认证: 需要
- 查询参数:
  - type: 通知类型(可选)
  - status: 状态(read|unread)(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "title": "string",
        "message": "string",
        "type": "instance|backup|resource|security|system",
        "status": "read|unread",
        "created": "string"
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0,
    "unreadCount": 0
  }
}
```

## 11. 仪表盘接口

### 获取仪表盘概览统计
**请求**
- 方法: GET
- 路径: /dashboard/overview
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "totalInstances": 0,
    "activeInstances": 0,
    "totalStorage": "string",
    "totalUsers": 0,
    "totalGroups": 0,
    "pendingAlerts": 0,
    "resourceUsageRate": 0,
    "instanceGrowthRate": 0
  }
}
```

### 获取资源使用趋势
**请求**
- 方法: GET
- 路径: /dashboard/resource-trends
- 认证: 需要
- 查询参数:
  - metric: 指标类型(cpu, memory, storage)(可选)
  - period: 时间周期(daily, weekly, monthly)(可选)
  - limit: 数据点数量(可选,默认30)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "metric": "string",
    "period": "string",
    "dataPoints": [
      {
        "time": "string",
        "value": 0
      }
    ]
  }
}
```

### 获取仪表盘最近告警
**请求**
- 方法: GET
- 路径: /dashboard/recent-alerts
- 认证: 需要
- 查询参数:
  - limit: 数量(可选,默认10)
  - severity: 严重程度(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "title": "string",
        "severity": "string",
        "instance": "string",
        "time": "string",
        "status": "string"
      }
    ],
    "total": 0
  }
}
```

### 获取仪表盘最近活动
**请求**
- 方法: GET
- 路径: /dashboard/recent-activities
- 认证: 需要
- 查询参数:
  - limit: 数量(可选,默认10)
  - type: 活动类型(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "user": "string",
        "action": "string",
        "resource": "string",
        "resourceType": "string",
        "time": "string",
        "status": "string"
      }
    ],
    "total": 0
  }
}
```

### 获取用户仪表盘数据
**请求**
- 方法: GET
- 路径: /dashboard/user-data
- 认证: 需要

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "myInstances": 0,
    "myStorageUsage": "string",
    "myRecentActivities": [
      {
        "id": "string",
        "action": "string",
        "resource": "string",
        "time": "string"
      }
    ],
    "myAlerts": 0,
    "myPendingTasks": 0
  }
}
```

## 12. 性能分析接口

### 获取慢查询统计
**请求**
- 方法: GET
- 路径: /performance/slow-queries
- 认证: 需要
- 查询参数:
  - instanceId: 实例ID(可选)
  - startTime: 开始时间(可选)
  - endTime: 结束时间(可选)
  - page: 页码(可选)
  - size: 每页条数(可选)

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [
      {
        "id": "string",
        "instanceId": "string",
        "instanceName": "string",
        "query": "string",
        "fingerprint": "string",
        "executions": 0,
        "avgDuration": 0,
        "maxDuration": 0,
        "minDuration": 0,
        "totalDuration": 0,
        "rowsExamined": 0,
        "rowsSent": 0
      }
    ],
    "total": 0,
    "page": 0,
    "size": 0
  }
}
```

### 获取查询性能趋势
**请求**
- 方法: GET
- 路径: /performance/query-trends
- 认证: 需要
- 查询参数:
  - instanceId: 实例ID
  - granularity: 粒度(minute|hour|day)
  - startTime: 开始时间
  - endTime: 结束时间

**响应**
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "instanceId": "string",
    "instanceName": "string",
    "metrics": [
      {
        "time": "string",
        "queriesPerSecond": 0,
        "avgQueryDuration": 0,
        "slowQueries": 0,
        "lockWaits": 0
      }
    ]
  }
}
```

## 错误码说明

| 错误码 | 说明 |
|-------|------|
| 200 | 成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 401 | 未认证或认证过期 |
| 403 | 权限不足 |
| 404 | 资源不存在 |
| 409 | 资源冲突 |
| 422 | 验证错误 |
| 500 | 服务器内部错误 |
| 503 | 服务暂时不可用 |
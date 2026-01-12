package main

import (
	"log"
	"time"

	"github.com/dbaas/mysql-platform/internal/config"
	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/handlers"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/router"
	"github.com/dbaas/mysql-platform/internal/scheduler"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	// 加载配置
	cfg := config.Load()

	// 设置Gin模式
	gin.SetMode(cfg.Server.Mode)

	// 连接数据库
	if err := database.Connect(cfg); err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	// 自动迁移数据库
	if err := database.AutoMigrate(); err != nil {
		log.Fatalf("Failed to migrate database: %v", err)
	}

	// 初始化定时任务调度器
	scheduler.Init()

	// 初始化告警调度器
	scheduler.InitAlertScheduler()

	// 初始化复制状态调度器
	scheduler.InitReplicationScheduler()
	if scheduler.GlobalReplicationScheduler != nil {
		scheduler.GlobalReplicationScheduler.Start()
	}

	// 初始化默认数据
	initDefaultData()

	// 预热系统资源缓存
	handlers.InitSystemResourcesCache()

	// 设置路由
	r := router.SetupRouter()

	// 启动服务器
	addr := ":" + cfg.Server.Port
	log.Printf("Server starting on %s", addr)
	if err := r.Run(addr); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}

// initDefaultData 初始化默认数据
func initDefaultData() {
	// 创建默认管理员用户
	var count int64
	database.DB.Model(&models.User{}).Count(&count)

	if count == 0 {
		hashedPassword, _ := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)

		admin := &models.User{
			Username: "admin",
			Password: string(hashedPassword),
			Name:     "系统管理员",
			Email:    "admin@dbaas.com",
			Role:     "system_admin",
			Status:   "active",
		}

		database.DB.Create(admin)
		log.Println("Default admin user created: username=admin, password=admin123")

		// 创建普通用户
		userPassword, _ := bcrypt.GenerateFromPassword([]byte("user123"), bcrypt.DefaultCost)
		user := &models.User{
			Username: "user",
			Password: string(userPassword),
			Name:     "普通用户",
			Email:    "user@dbaas.com",
			Role:     "member",
			Status:   "active",
		}
		database.DB.Create(user)
		log.Println("Default user created: username=user, password=user123")
	} else {
		// 修复现有用户的角色
		var adminUser models.User
		if err := database.DB.Where("username = ?", "admin").First(&adminUser).Error; err == nil {
			if adminUser.Role == "admin" {
				database.DB.Model(&adminUser).Update("Role", "system_admin")
				log.Println("Fixed admin user role to system_admin")
			}
		}

		var normalUser models.User
		if err := database.DB.Where("username = ?", "user").First(&normalUser).Error; err == nil {
			if normalUser.Role == "user" {
				database.DB.Model(&normalUser).Update("Role", "member")
				log.Println("Fixed normal user role to member")
			}
		}
	}

	// 创建默认组
	var groupCount int64
	database.DB.Model(&models.Group{}).Count(&groupCount)

	if groupCount == 0 {
		defaultGroup := &models.Group{
			Name:         "默认组",
			Description:  "系统默认工作组",
			MaxInstances: 10,
			MaxStorage:   107374182400, // 100GB
			Status:       "active",
		}
		database.DB.Create(defaultGroup)
		log.Println("Default group created")
	}

	// 创建示例实例（可选）
	var instanceCount int64
	database.DB.Model(&models.Instance{}).Count(&instanceCount)

	if instanceCount == 0 {
		var adminUser models.User
		database.DB.Where("username = ?", "admin").First(&adminUser)

		instance := &models.Instance{
			Name:         "示例MySQL实例",
			Type:         "standalone",
			Version:      "8.0",
			Status:       "running",
			Storage:      10737418240, // 10GB
			ContainerID:  "mysql-demo-001",
			Host:         "localhost",
			Port:         3306,
			DatabaseName: "mysql",
			Username:     "root",
			Password:     "mysql@demo123",
			CreatorID:    &adminUser.ID,
			Config: models.InstanceConfig{
				CPU:             2,
				Memory:          4096,
				Storage:         "10GB",
				DatabaseVersion: "8.0",
				Mode:            "standalone",
				Role:            "master",
				MaxConnections:  151,
			},
		}
		instance.CreatedAt = time.Now()
		database.DB.Create(instance)
		log.Println("Demo instance created")
	}
}

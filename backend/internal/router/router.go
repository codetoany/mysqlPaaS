package router

import (
	"github.com/dbaas/mysql-platform/internal/handlers"
	"github.com/dbaas/mysql-platform/internal/middleware"
	"github.com/gin-gonic/gin"
)

// SetupRouter 配置路由
func SetupRouter() *gin.Engine {
	r := gin.New()

	// 全局中间件
	r.Use(middleware.LoggerMiddleware())
	r.Use(middleware.CORSMiddleware())
	r.Use(gin.Recovery())

	// 实例化处理器
	authHandler := handlers.NewAuthHandler()
	instanceHandler := handlers.NewInstanceHandler()
	backupHandler := handlers.NewBackupHandler()
	userHandler := handlers.NewUserHandler()
	groupHandler := handlers.NewGroupHandler()
	dashboardHandler := handlers.NewDashboardHandler()
	monitoringHandler := handlers.NewMonitoringHandler()
	otherHandlers := handlers.NewOtherHandlers()
	alertHandler := handlers.NewAlertHandler()
	upgradeHandler := handlers.NewUpgradeHandler()
	scaleHandler := handlers.NewScaleHandler()

	// API v1 路由组
	v1 := r.Group("/api/v1")
	{
		// 认证路由（无需认证）
		auth := v1.Group("/auth")
		{
			auth.POST("/login", authHandler.Login)
			auth.POST("/logout", middleware.AuthMiddleware(), authHandler.Logout)
			auth.GET("/me", middleware.AuthMiddleware(), authHandler.GetMe)
		}

		// 公开API（无需认证）
		v1.GET("/public/config", otherHandlers.GetPublicConfig)

		// 需要认证的路由
		authenticated := v1.Group("")
		authenticated.Use(middleware.AuthMiddleware())
		{
			// 实例管理
			instances := authenticated.Group("/instances")
			{
				instances.GET("", instanceHandler.ListInstances)
				instances.POST("", instanceHandler.CreateInstance)
				instances.GET("/:id", instanceHandler.GetInstance)
				instances.PUT("/:id", instanceHandler.UpdateInstance)
				instances.DELETE("/:id", instanceHandler.DeleteInstance)
				instances.POST("/:id/action", instanceHandler.InstanceAction)
				instances.GET("/:id/configurations", instanceHandler.ListConfigurations)
				instances.PUT("/:id/configurations", instanceHandler.UpdateConfigurations)
				// 备份策略路由
				instances.GET("/:id/backup-policies", backupHandler.ListBackupPolicies)
				instances.POST("/:id/backup-policies", backupHandler.CreateBackupPolicy)
				instances.PUT("/:id/backup-policies/:policyId", backupHandler.UpdateBackupPolicy)
				instances.DELETE("/:id/backup-policies/:policyId", backupHandler.DeleteBackupPolicy)
				// IP白名单路由
				instances.GET("/:id/whitelist", handlers.GetInstanceWhitelist)
				instances.POST("/:id/whitelist", handlers.AddIPToWhitelist)
				instances.POST("/:id/whitelist/batch", handlers.BatchAddToWhitelist)
				instances.PUT("/:id/whitelist/:itemId", handlers.UpdateWhitelistItem)
				instances.DELETE("/:id/whitelist/:itemId", handlers.DeleteWhitelistItem)
				// 慢查询路由
				instances.GET("/:id/slow-queries", handlers.GetSlowQueries)
				instances.GET("/:id/slow-queries/:queryId", handlers.GetSlowQueryDetail)
				// 升级和复制管理路由
				instances.GET("/:id/upgrade/check", upgradeHandler.CheckUpgradePrerequisites)
				instances.POST("/:id/upgrade", upgradeHandler.StartUpgrade)
				instances.GET("/:id/replication/status", upgradeHandler.GetReplicationStatus)
				instances.POST("/:id/replication/pause", upgradeHandler.PauseReplication)
				instances.POST("/:id/replication/resume", upgradeHandler.ResumeReplication)
				instances.POST("/:id/replication/resync", upgradeHandler.ResyncReplication)
				instances.POST("/:id/replication/detach", upgradeHandler.DetachSlave)
				// 扩缩容路由
				instances.GET("/:id/scale", scaleHandler.GetScaleInfo)
				instances.PUT("/:id/scale/spec", scaleHandler.ScaleSpec)
				instances.PUT("/:id/scale/storage", scaleHandler.ScaleStorage)
				instances.PUT("/:id/scale/cluster", scaleHandler.ScaleCluster)
			}

			// 升级任务管理
			upgrade := authenticated.Group("/upgrade")
			{
				upgrade.GET("/tasks", upgradeHandler.GetUpgradeTasks)
				upgrade.GET("/tasks/:taskId", upgradeHandler.GetUpgradeTask)
				upgrade.POST("/tasks/:taskId/cancel", upgradeHandler.CancelUpgradeTask)
			}

			// 复制关系管理
			replication := authenticated.Group("/replication")
			{
				replication.GET("/relations", upgradeHandler.GetReplicationRelations)
			}

			// 备份管理
			backups := authenticated.Group("/backups")
			{
				backups.GET("", backupHandler.ListBackups)
				backups.POST("", backupHandler.CreateBackup)
				backups.DELETE("/:id", backupHandler.DeleteBackup)
				backups.POST("/:id/restore", backupHandler.RestoreBackup)
			}

			// 用户管理（需要管理员权限）
			users := authenticated.Group("/users")
			users.Use(middleware.AdminMiddleware())
			{
				users.GET("", userHandler.ListUsers)
				users.POST("", userHandler.CreateUser)
				users.PUT("/:id", userHandler.UpdateUser)
				users.DELETE("/:id", userHandler.DeleteUser)
			}

			// 组管理（需要管理员权限）
			groups := authenticated.Group("/groups")
			groups.Use(middleware.AdminMiddleware())
			{
				groups.GET("", groupHandler.ListGroups)
				groups.POST("", groupHandler.CreateGroup)
				groups.PUT("/:id", groupHandler.UpdateGroup)
				groups.DELETE("/:id", groupHandler.DeleteGroup)
				groups.GET("/resources/distribution", otherHandlers.GetGroupsResourcesDistribution)
			}

			// 组资源（所有认证用户可访问）
			// authenticated.GET("/groups/:id/resources", groupHandler.GetGroupResources)
			otherGroup := authenticated.Group("/other") // Define otherGroup here
			// otherGroup.GET("/groups-resources-analysis", otherHandlers.GetGroupsResourcesAnalysis)
			// otherGroup.GET("/groups-resources-distribution", otherHandlers.GetGroupsResourcesDistribution)
			otherGroup.POST("/execute-sql", otherHandlers.ExecuteSQL) // Add this

			// 监控
			monitoring := authenticated.Group("/monitoring")
			{
				monitoring.GET("/global", monitoringHandler.GetGlobalMetrics)
				monitoring.GET("/instances/:id", monitoringHandler.GetInstanceMetrics)
				monitoring.GET("/instances/:id/realtime", monitoringHandler.GetRealtimeMetrics)
			}

			// SQL工作台
			sql := authenticated.Group("/sql")
			{
				sql.POST("/execute", otherHandlers.ExecuteSQL)
				// sql.GET("/history", otherHandlers.GetSQLHistory)
				// sql.GET("/schema/:instanceId", otherHandlers.GetSchema)
			}

			// 审计日志（需要管理员权限）
			audit := authenticated.Group("/audit")
			audit.Use(middleware.AdminMiddleware())
			{
				// audit.GET("/logs", otherHandlers.GetAuditLogs)
				// audit.GET("/events", otherHandlers.GetSystemEvents)
			}
			_ = audit // 避免 unused 错误

			// 系统配置（需要管理员权限）
			system := authenticated.Group("/system")
			system.Use(middleware.AdminMiddleware())
			{
				system.GET("/config", otherHandlers.GetSystemConfig)
				system.PUT("/config", otherHandlers.UpdateSystemConfig)
			}

			// 通知管理
			notifications := authenticated.Group("/notifications")
			{
				notifications.GET("/settings", otherHandlers.GetNotificationSettings)
				notifications.PUT("/settings", otherHandlers.UpdateNotificationSettings)
				notifications.GET("/history", otherHandlers.GetNotificationHistory)
				notifications.POST("/mark-all-read", otherHandlers.MarkAllNotificationsRead)
				notifications.DELETE("", otherHandlers.ClearNotifications)
			}

			// 仪表盘
			dashboard := authenticated.Group("/dashboard")
			{
				dashboard.GET("/overview", dashboardHandler.GetOverview)
				dashboard.GET("/system-resources", dashboardHandler.GetSystemResources)
				dashboard.GET("/resource-trends", dashboardHandler.GetResourceTrends)
				dashboard.GET("/recent-alerts", dashboardHandler.GetRecentAlerts)
				dashboard.GET("/recent-activities", dashboardHandler.GetRecentActivities)
				dashboard.GET("/user-data", dashboardHandler.GetUserData)
			}

			// 告警管理
			alerts := authenticated.Group("/alerts")
			{
				// 告警规则
				alerts.GET("/rules", alertHandler.GetAlertRules)
				alerts.GET("/rules/:id", alertHandler.GetAlertRule)
				alerts.POST("/rules", alertHandler.CreateAlertRule)
				alerts.PUT("/rules/:id", alertHandler.UpdateAlertRule)
				alerts.DELETE("/rules/:id", alertHandler.DeleteAlertRule)
				alerts.POST("/rules/:id/toggle", alertHandler.ToggleAlertRule)

				// 告警事件
				alerts.GET("/events", alertHandler.GetAlertEvents)
				alerts.GET("/events/:id", alertHandler.GetAlertEvent)
				alerts.POST("/events/:id/acknowledge", alertHandler.AcknowledgeAlert)
				alerts.POST("/events/:id/close", alertHandler.CloseAlert)
				alerts.POST("/events/batch", alertHandler.BatchAlertAction)
				alerts.GET("/events/export", alertHandler.ExportAlerts)

				// 告警静默
				alerts.GET("/silences", alertHandler.GetAlertSilences)
				alerts.POST("/silences", alertHandler.CreateAlertSilence)
				alerts.DELETE("/silences/:id", alertHandler.DeleteAlertSilence)
				alerts.POST("/silences/:id/end", alertHandler.EndAlertSilence)

				// 告警统计
				alerts.GET("/stats", alertHandler.GetAlertStats)

				// 邮件配置
				alerts.GET("/email-config", alertHandler.GetEmailConfig)
				alerts.PUT("/email-config", alertHandler.UpdateEmailConfig)
				alerts.POST("/email-config/test", alertHandler.TestEmailConfig)
			}

			// 性能分析
			performance := authenticated.Group("/performance")
			{
				// performance.GET("/slow-queries", otherHandlers.GetSlowQueries)
				// performance.GET("/query-trends", otherHandlers.GetQueryTrends)
			}
			_ = performance
		}
	}

	// 健康检查接口
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"status":  "healthy",
			"service": "mysql-dbaas-backend",
		})
	})

	return r
}

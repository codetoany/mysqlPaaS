package handlers

import (
	"context"
	"fmt"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/middleware"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/docker"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// ScaleHandler 扩缩容处理器
type ScaleHandler struct{}

// NewScaleHandler 创建扩缩容处理器
func NewScaleHandler() *ScaleHandler {
	return &ScaleHandler{}
}

// ScaleSpecRequest 规格升级请求
type ScaleSpecRequest struct {
	CPU    int `json:"cpu" binding:"required,min=1"`
	Memory int `json:"memory" binding:"required,min=1"` // GB
}

// ScaleStorageRequest 存储扩容请求
type ScaleStorageRequest struct {
	Storage int64 `json:"storage" binding:"required"` // bytes
}

// ScaleSpec 升级规格（CPU/内存）
// PUT /api/v1/instances/:id/scale/spec
func (h *ScaleHandler) ScaleSpec(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req ScaleSpecRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误: "+err.Error())
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 检查实例状态
	if instance.Status != "running" && instance.Status != "stopped" {
		response.BadRequest(c, "实例状态不允许升级规格")
		return
	}

	oldCPU := instance.Config.CPU
	oldMemory := instance.Config.Memory

	// 不允许降配
	if req.CPU < oldCPU {
		response.BadRequest(c, fmt.Sprintf("CPU不能降低，当前: %d核", oldCPU))
		return
	}
	if req.Memory < oldMemory {
		response.BadRequest(c, fmt.Sprintf("内存不能降低，当前: %dMB", oldMemory))
		return
	}

	// 如果没有变化
	if req.CPU == oldCPU && req.Memory == oldMemory {
		response.BadRequest(c, "规格没有变化")
		return
	}

	// 更新 Docker 容器资源限制
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	err = docker.UpdateContainerResources(ctx, instance.ContainerID, int64(req.CPU), int64(req.Memory)*1024*1024*1024)
	if err != nil {
		response.InternalServerError(c, "更新容器资源失败: "+err.Error())
		return
	}

	// 更新数据库记录
	instance.Config.CPU = req.CPU
	instance.Config.Memory = req.Memory
	if err := database.DB.Save(&instance).Error; err != nil {
		response.InternalServerError(c, "保存配置失败")
		return
	}

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "scale_spec",
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, gin.H{
		"id":        instance.ID.String(),
		"oldCpu":    oldCPU,
		"newCpu":    req.CPU,
		"oldMemory": oldMemory,
		"newMemory": req.Memory,
		"message":   "规格升级成功",
	})
}

// ScaleStorage 存储扩容
// PUT /api/v1/instances/:id/scale/storage
func (h *ScaleHandler) ScaleStorage(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req ScaleStorageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误: "+err.Error())
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 检查实例状态
	if instance.Status != "running" && instance.Status != "stopped" {
		response.BadRequest(c, "实例状态不允许扩容")
		return
	}

	oldStorage := instance.Storage

	// 不允许缩容
	if req.Storage <= oldStorage {
		response.BadRequest(c, fmt.Sprintf("存储空间只能扩大，当前: %s", formatStorageBytes(oldStorage)))
		return
	}

	// 更新数据库记录（Docker 容器的存储通常由卷管理，这里只更新配额记录）
	instance.Storage = req.Storage
	instance.Config.Storage = formatStorageBytes(req.Storage)
	if err := database.DB.Save(&instance).Error; err != nil {
		response.InternalServerError(c, "保存配置失败")
		return
	}

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "scale_storage",
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, gin.H{
		"id":         instance.ID.String(),
		"oldStorage": formatStorageBytes(oldStorage),
		"newStorage": formatStorageBytes(req.Storage),
		"message":    "存储扩容成功",
	})
}

// ScaleCluster 主从集群整体升级
// PUT /api/v1/instances/:id/scale/cluster
func (h *ScaleHandler) ScaleCluster(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req struct {
		CPU     int   `json:"cpu"`
		Memory  int   `json:"memory"`
		Storage int64 `json:"storage"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var master models.Instance
	if err := database.DB.First(&master, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 检查是否为主库
	if master.Type != "master-slave" || master.MasterID != nil {
		response.BadRequest(c, "只有主库可以进行集群升级")
		return
	}

	// 获取所有从库
	var slaves []models.Instance
	database.DB.Where("master_id = ?", master.ID).Find(&slaves)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	results := []gin.H{}
	var errors []string

	// 升级主库
	if req.CPU > 0 && req.Memory > 0 {
		if req.CPU >= master.Config.CPU && req.Memory >= master.Config.Memory {
			err := docker.UpdateContainerResources(ctx, master.ContainerID, int64(req.CPU), int64(req.Memory)*1024*1024*1024)
			if err != nil {
				errors = append(errors, fmt.Sprintf("主库规格升级失败: %v", err))
			} else {
				master.Config.CPU = req.CPU
				master.Config.Memory = req.Memory
				database.DB.Save(&master)
				results = append(results, gin.H{"instance": master.Name, "type": "master", "action": "spec", "status": "success"})
			}
		}
	}
	if req.Storage > 0 && req.Storage > master.Storage {
		master.Storage = req.Storage
		master.Config.Storage = formatStorageBytes(req.Storage)
		database.DB.Save(&master)
		results = append(results, gin.H{"instance": master.Name, "type": "master", "action": "storage", "status": "success"})
	}

	// 升级所有从库
	for _, slave := range slaves {
		if req.CPU > 0 && req.Memory > 0 {
			if req.CPU >= slave.Config.CPU && req.Memory >= slave.Config.Memory {
				err := docker.UpdateContainerResources(ctx, slave.ContainerID, int64(req.CPU), int64(req.Memory)*1024*1024*1024)
				if err != nil {
					errors = append(errors, fmt.Sprintf("从库 %s 规格升级失败: %v", slave.Name, err))
				} else {
					slave.Config.CPU = req.CPU
					slave.Config.Memory = req.Memory
					database.DB.Save(&slave)
					results = append(results, gin.H{"instance": slave.Name, "type": "slave", "action": "spec", "status": "success"})
				}
			}
		}
		if req.Storage > 0 && req.Storage > slave.Storage {
			slave.Storage = req.Storage
			slave.Config.Storage = formatStorageBytes(req.Storage)
			database.DB.Save(&slave)
			results = append(results, gin.H{"instance": slave.Name, "type": "slave", "action": "storage", "status": "success"})
		}
	}

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "scale_cluster",
		ResourceType: "instance",
		ResourceID:   &master.ID,
		ResourceName: master.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	resp := gin.H{
		"results": results,
		"message": "集群升级完成",
	}
	if len(errors) > 0 {
		resp["errors"] = errors
	}

	response.Success(c, resp)
}

// GetScaleInfo 获取实例当前规格信息
// GET /api/v1/instances/:id/scale
func (h *ScaleHandler) GetScaleInfo(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 获取从库信息（如果是主库）
	var slaves []gin.H
	if instance.Type == "master-slave" && instance.MasterID == nil {
		var slaveInstances []models.Instance
		database.DB.Where("master_id = ?", instance.ID).Find(&slaveInstances)
		for _, s := range slaveInstances {
			slaves = append(slaves, gin.H{
				"id":      s.ID.String(),
				"name":    s.Name,
				"cpu":     s.Config.CPU,
				"memory":  s.Config.Memory,
				"storage": formatStorageBytes(s.Storage),
			})
		}
	}

	resp := gin.H{
		"id":        instance.ID.String(),
		"name":      instance.Name,
		"type":      instance.Type,
		"status":    instance.Status,
		"cpu":       instance.Config.CPU,
		"memory":    instance.Config.Memory,
		"storage":   formatStorageBytes(instance.Storage),
		"storageBytes": instance.Storage,
		"isMaster":  instance.Type == "master-slave" && instance.MasterID == nil,
		"slaves":    slaves,
	}

	response.Success(c, resp)
}

func formatStorageBytes(bytes int64) string {
	const unit = 1024
	if bytes < unit {
		return fmt.Sprintf("%d B", bytes)
	}
	div, exp := int64(unit), 0
	for n := bytes / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%d %cB", bytes/div, "KMGTPE"[exp])
}

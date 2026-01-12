package handlers

import (
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/services"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// UpgradeHandler 升级处理器
type UpgradeHandler struct {
	replicationService *services.ReplicationService
}

// NewUpgradeHandler 创建升级处理器
func NewUpgradeHandler() *UpgradeHandler {
	return &UpgradeHandler{
		replicationService: services.NewReplicationService(),
	}
}

// CheckUpgradePrerequisites 检查升级前置条件
// GET /api/v1/instances/:id/upgrade/check
func (h *UpgradeHandler) CheckUpgradePrerequisites(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	result, err := h.replicationService.CheckUpgradePrerequisites(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, result)
}

// StartUpgrade 发起升级
// POST /api/v1/instances/:id/upgrade
func (h *UpgradeHandler) StartUpgrade(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req models.UpgradeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误: "+err.Error())
		return
	}

	// 获取当前用户
	username := "system"
	if userID, exists := c.Get("userID"); exists {
		username = userID.(string)
	}

	config := &models.UpgradeConfig{
		SlaveCPU:      req.SlaveCPU,
		SlaveMemory:   req.SlaveMemory,
		SlaveStorage:  req.SlaveStorage,
		SlaveReadOnly: req.SlaveReadOnly,
	}

	task, err := h.replicationService.StartUpgrade(instanceID, config, username)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, task)
}


// GetUpgradeTasks 获取升级任务列表
// GET /api/v1/upgrade/tasks
func (h *UpgradeHandler) GetUpgradeTasks(c *gin.Context) {
	instanceIDStr := c.Query("instanceId")

	var masterID *uuid.UUID
	if instanceIDStr != "" {
		id, err := uuid.Parse(instanceIDStr)
		if err != nil {
			response.BadRequest(c, "无效的实例ID")
			return
		}
		masterID = &id
	}

	tasks, err := h.replicationService.GetUpgradeTasks(masterID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, tasks)
}

// GetUpgradeTask 获取升级任务详情
// GET /api/v1/upgrade/tasks/:taskId
func (h *UpgradeHandler) GetUpgradeTask(c *gin.Context) {
	taskIDStr := c.Param("taskId")

	taskID, err := uuid.Parse(taskIDStr)
	if err != nil {
		response.BadRequest(c, "无效的任务ID")
		return
	}

	task, err := h.replicationService.GetUpgradeTask(taskID)
	if err != nil {
		response.NotFound(c, "任务不存在")
		return
	}

	response.Success(c, task)
}

// CancelUpgradeTask 取消升级任务
// POST /api/v1/upgrade/tasks/:taskId/cancel
func (h *UpgradeHandler) CancelUpgradeTask(c *gin.Context) {
	taskIDStr := c.Param("taskId")

	taskID, err := uuid.Parse(taskIDStr)
	if err != nil {
		response.BadRequest(c, "无效的任务ID")
		return
	}

	err = h.replicationService.CancelUpgradeTask(taskID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "任务已取消"})
}

// GetReplicationStatus 获取复制状态
// GET /api/v1/instances/:id/replication/status
func (h *UpgradeHandler) GetReplicationStatus(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	status, err := h.replicationService.GetReplicationStatus(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	// 转换为响应格式
	resp := &models.ReplicationStatusResponse{
		SlaveIORunning:      status.SlaveIORunning,
		SlaveSQLRunning:     status.SlaveSQLRunning,
		SecondsBehindMaster: status.SecondsBehindMaster,
		LastError:           status.LastError,
		Status:              status.GetStatusType(30), // 30秒阈值
	}

	if status.LastCheckedAt != nil {
		resp.LastCheckedAt = status.LastCheckedAt.Format("2006-01-02 15:04:05")
	}

	response.Success(c, resp)
}

// PauseReplication 暂停复制
// POST /api/v1/instances/:id/replication/pause
func (h *UpgradeHandler) PauseReplication(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	err = h.replicationService.PauseReplication(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "复制已暂停"})
}

// ResumeReplication 恢复复制
// POST /api/v1/instances/:id/replication/resume
func (h *UpgradeHandler) ResumeReplication(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	err = h.replicationService.ResumeReplication(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "复制已恢复"})
}

// ResyncReplication 重新同步
// POST /api/v1/instances/:id/replication/resync
func (h *UpgradeHandler) ResyncReplication(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	err = h.replicationService.ResyncReplication(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "重新同步已启动"})
}

// DetachSlave 解除主从关系
// POST /api/v1/instances/:id/replication/detach
func (h *UpgradeHandler) DetachSlave(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	err = h.replicationService.DetachSlave(instanceID)
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "主从关系已解除"})
}

// GetReplicationRelations 获取所有复制关系
// GET /api/v1/replication/relations
func (h *UpgradeHandler) GetReplicationRelations(c *gin.Context) {
	relations, err := h.replicationService.GetAllReplicationRelations()
	if err != nil {
		response.Error(c, 500, err.Error())
		return
	}

	// 转换为响应格式
	result := make([]gin.H, 0, len(relations))
	for _, r := range relations {
		// 默认状态为异常
		displayStatus := "error"
		var delay *int

		// 获取实际复制状态
		if status, err := h.replicationService.GetReplicationStatus(r.SlaveID); err == nil && status != nil {
			if status.SlaveIORunning && status.SlaveSQLRunning {
				if status.SecondsBehindMaster != nil && *status.SecondsBehindMaster > 10 {
					displayStatus = "lagging"
					delay = status.SecondsBehindMaster
				} else {
					displayStatus = "normal"
					delay = status.SecondsBehindMaster
				}
			}
		}

		item := gin.H{
			"id":       r.ID.String(),
			"masterId": r.MasterID.String(),
			"slaveId":  r.SlaveID.String(),
			"status":   displayStatus,
			"delay":    delay,
		}
		result = append(result, item)
	}

	response.Success(c, result)
}

package handlers

import (
	"encoding/csv"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/services"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// AlertHandler 告警处理器
type AlertHandler struct {
	alertService *services.AlertService
	emailService *services.EmailService
}

// NewAlertHandler 创建告警处理器
func NewAlertHandler() *AlertHandler {
	return &AlertHandler{
		alertService: services.NewAlertService(),
		emailService: services.NewEmailService(),
	}
}

// ========== Alert Rules API ==========

// GetAlertRules 获取告警规则列表
func (h *AlertHandler) GetAlertRules(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))
	metric := c.Query("metric")
	severity := c.Query("severity")
	enabled := c.Query("enabled")

	query := database.DB.Model(&models.AlertRule{})

	if metric != "" {
		query = query.Where("metric = ?", metric)
	}
	if severity != "" {
		query = query.Where("severity = ?", severity)
	}
	if enabled != "" {
		query = query.Where("enabled = ?", enabled == "true")
	}

	var total int64
	query.Count(&total)

	var rules []models.AlertRule
	offset := (page - 1) * size
	if err := query.Order("created_at DESC").Offset(offset).Limit(size).Find(&rules).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "获取告警规则失败")
		return
	}

	items := make([]*models.AlertRuleResponse, len(rules))
	for i, rule := range rules {
		items[i] = rule.ToResponse()
	}

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// GetAlertRule 获取单个告警规则
func (h *AlertHandler) GetAlertRule(c *gin.Context) {
	id := c.Param("id")
	ruleID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的规则ID")
		return
	}

	var rule models.AlertRule
	if err := database.DB.First(&rule, ruleID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "规则不存在")
		return
	}

	response.Success(c, rule.ToResponse())
}


// CreateAlertRuleRequest 创建告警规则请求
type CreateAlertRuleRequest struct {
	Name        string   `json:"name" binding:"required,max=100"`
	Description string   `json:"description" binding:"max=500"`
	Metric      string   `json:"metric" binding:"required"`
	Operator    string   `json:"operator" binding:"required"`
	Threshold   float64  `json:"threshold" binding:"required"`
	Duration    int      `json:"duration" binding:"min=1"`
	Severity    string   `json:"severity" binding:"required"`
	InstanceIDs []string `json:"instanceIds"`
	Recipients  []string `json:"recipients"`
	Enabled     *bool    `json:"enabled"`
}

// CreateAlertRule 创建告警规则
func (h *AlertHandler) CreateAlertRule(c *gin.Context) {
	var req CreateAlertRuleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
		return
	}

	// 验证指标
	if !models.IsValidMetric(req.Metric) {
		response.Error(c, http.StatusBadRequest, "无效的监控指标")
		return
	}

	// 验证运算符
	if !models.IsValidOperator(req.Operator) {
		response.Error(c, http.StatusBadRequest, "无效的比较运算符")
		return
	}

	// 验证告警级别
	if !models.IsValidSeverity(req.Severity) {
		response.Error(c, http.StatusBadRequest, "无效的告警级别")
		return
	}

	// 检查名称是否重复
	var count int64
	database.DB.Model(&models.AlertRule{}).Where("name = ?", req.Name).Count(&count)
	if count > 0 {
		response.Error(c, http.StatusBadRequest, "规则名称已存在")
		return
	}

	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}

	duration := req.Duration
	if duration == 0 {
		duration = 5
	}

	rule := &models.AlertRule{
		Name:        req.Name,
		Description: req.Description,
		Metric:      req.Metric,
		Operator:    req.Operator,
		Threshold:   req.Threshold,
		Duration:    duration,
		Severity:    req.Severity,
		InstanceIDs: models.JoinStrings(req.InstanceIDs),
		Recipients:  models.JoinStrings(req.Recipients),
		Enabled:     enabled,
	}

	if err := database.DB.Create(rule).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "创建告警规则失败")
		return
	}

	response.Success(c, rule.ToResponse())
}

// UpdateAlertRule 更新告警规则
func (h *AlertHandler) UpdateAlertRule(c *gin.Context) {
	id := c.Param("id")
	ruleID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的规则ID")
		return
	}

	var rule models.AlertRule
	if err := database.DB.First(&rule, ruleID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "规则不存在")
		return
	}

	var req CreateAlertRuleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
		return
	}

	// 验证
	if req.Metric != "" && !models.IsValidMetric(req.Metric) {
		response.Error(c, http.StatusBadRequest, "无效的监控指标")
		return
	}
	if req.Operator != "" && !models.IsValidOperator(req.Operator) {
		response.Error(c, http.StatusBadRequest, "无效的比较运算符")
		return
	}
	if req.Severity != "" && !models.IsValidSeverity(req.Severity) {
		response.Error(c, http.StatusBadRequest, "无效的告警级别")
		return
	}

	// 检查名称是否重复（排除自身）
	if req.Name != "" && req.Name != rule.Name {
		var count int64
		database.DB.Model(&models.AlertRule{}).Where("name = ? AND id != ?", req.Name, ruleID).Count(&count)
		if count > 0 {
			response.Error(c, http.StatusBadRequest, "规则名称已存在")
			return
		}
	}

	// 更新字段
	updates := map[string]interface{}{}
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Description != "" {
		updates["description"] = req.Description
	}
	if req.Metric != "" {
		updates["metric"] = req.Metric
	}
	if req.Operator != "" {
		updates["operator"] = req.Operator
	}
	if req.Threshold != 0 {
		updates["threshold"] = req.Threshold
	}
	if req.Duration > 0 {
		updates["duration"] = req.Duration
	}
	if req.Severity != "" {
		updates["severity"] = req.Severity
	}
	if req.InstanceIDs != nil {
		updates["instance_ids"] = models.JoinStrings(req.InstanceIDs)
	}
	if req.Recipients != nil {
		updates["recipients"] = models.JoinStrings(req.Recipients)
	}
	if req.Enabled != nil {
		updates["enabled"] = *req.Enabled
	}

	if err := database.DB.Model(&rule).Updates(updates).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "更新告警规则失败")
		return
	}

	database.DB.First(&rule, ruleID)
	response.Success(c, rule.ToResponse())
}

// DeleteAlertRule 删除告警规则
func (h *AlertHandler) DeleteAlertRule(c *gin.Context) {
	id := c.Param("id")
	ruleID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的规则ID")
		return
	}

	var rule models.AlertRule
	if err := database.DB.First(&rule, ruleID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "规则不存在")
		return
	}

	if err := database.DB.Delete(&rule).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "删除告警规则失败")
		return
	}

	response.Success(c, gin.H{"message": "删除成功"})
}

// ToggleAlertRule 启用/禁用告警规则
func (h *AlertHandler) ToggleAlertRule(c *gin.Context) {
	id := c.Param("id")
	ruleID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的规则ID")
		return
	}

	var rule models.AlertRule
	if err := database.DB.First(&rule, ruleID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "规则不存在")
		return
	}

	rule.Enabled = !rule.Enabled
	if err := database.DB.Save(&rule).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "更新规则状态失败")
		return
	}

	response.Success(c, rule.ToResponse())
}


// ========== Alert Events API ==========

// GetAlertEvents 获取告警事件列表
func (h *AlertHandler) GetAlertEvents(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))
	status := c.Query("status")
	severity := c.Query("severity")
	instanceID := c.Query("instanceId")
	ruleID := c.Query("ruleId")
	startTime := c.Query("startTime")
	endTime := c.Query("endTime")

	query := database.DB.Model(&models.AlertEvent{}).Preload("Rule")

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if severity != "" {
		query = query.Where("severity = ?", severity)
	}
	if instanceID != "" {
		if uid, err := uuid.Parse(instanceID); err == nil {
			query = query.Where("instance_id = ?", uid)
		}
	}
	if ruleID != "" {
		if uid, err := uuid.Parse(ruleID); err == nil {
			query = query.Where("rule_id = ?", uid)
		}
	}
	if startTime != "" {
		if t, err := time.Parse("2006-01-02", startTime); err == nil {
			query = query.Where("fired_at >= ?", t)
		}
	}
	if endTime != "" {
		if t, err := time.Parse("2006-01-02", endTime); err == nil {
			query = query.Where("fired_at < ?", t.AddDate(0, 0, 1))
		}
	}

	var total int64
	query.Count(&total)

	var events []models.AlertEvent
	offset := (page - 1) * size
	if err := query.Order("fired_at DESC").Offset(offset).Limit(size).Find(&events).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "获取告警事件失败")
		return
	}

	items := make([]*models.AlertEventResponse, len(events))
	for i, event := range events {
		items[i] = event.ToResponse()
	}

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// GetAlertEvent 获取告警事件详情
func (h *AlertHandler) GetAlertEvent(c *gin.Context) {
	id := c.Param("id")
	eventID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的事件ID")
		return
	}

	var event models.AlertEvent
	if err := database.DB.Preload("Rule").Preload("Instance").First(&event, eventID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "事件不存在")
		return
	}

	response.Success(c, event.ToResponse())
}

// AcknowledgeAlert 确认告警
func (h *AlertHandler) AcknowledgeAlert(c *gin.Context) {
	id := c.Param("id")
	eventID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的事件ID")
		return
	}

	// 获取当前用户
	username := c.GetString("username")
	if username == "" {
		username = "system"
	}

	if err := h.alertService.AcknowledgeAlert(eventID, username); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "确认成功"})
}

// CloseAlert 关闭告警
func (h *AlertHandler) CloseAlert(c *gin.Context) {
	id := c.Param("id")
	eventID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的事件ID")
		return
	}

	username := c.GetString("username")
	if username == "" {
		username = "system"
	}

	if err := h.alertService.CloseAlert(eventID, username); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "关闭成功"})
}

// BatchAlertActionRequest 批量操作请求
type BatchAlertActionRequest struct {
	EventIDs []string `json:"eventIds" binding:"required"`
	Action   string   `json:"action" binding:"required"` // acknowledge, close
}

// BatchAlertAction 批量操作告警
func (h *AlertHandler) BatchAlertAction(c *gin.Context) {
	var req BatchAlertActionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误")
		return
	}

	if len(req.EventIDs) == 0 {
		response.Error(c, http.StatusBadRequest, "请选择要操作的告警")
		return
	}

	eventIDs := make([]uuid.UUID, 0, len(req.EventIDs))
	for _, id := range req.EventIDs {
		if uid, err := uuid.Parse(id); err == nil {
			eventIDs = append(eventIDs, uid)
		}
	}

	username := c.GetString("username")
	if username == "" {
		username = "system"
	}

	var err error
	switch req.Action {
	case "acknowledge":
		err = h.alertService.BatchAcknowledge(eventIDs, username)
	case "close":
		err = h.alertService.BatchClose(eventIDs, username)
	default:
		response.Error(c, http.StatusBadRequest, "无效的操作类型")
		return
	}

	if err != nil {
		response.Error(c, http.StatusInternalServerError, "批量操作失败")
		return
	}

	response.Success(c, gin.H{"message": "操作成功", "count": len(eventIDs)})
}


// ========== Alert Silences API ==========

// GetAlertSilences 获取静默规则列表
func (h *AlertHandler) GetAlertSilences(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))
	active := c.Query("active")

	query := database.DB.Model(&models.AlertSilence{}).Preload("Rule").Preload("Instance")

	if active != "" {
		query = query.Where("active = ?", active == "true")
	}

	var total int64
	query.Count(&total)

	var silences []models.AlertSilence
	offset := (page - 1) * size
	if err := query.Order("created_at DESC").Offset(offset).Limit(size).Find(&silences).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "获取静默规则失败")
		return
	}

	items := make([]*models.AlertSilenceResponse, len(silences))
	for i, silence := range silences {
		items[i] = silence.ToResponse()
	}

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// CreateAlertSilenceRequest 创建静默规则请求
type CreateAlertSilenceRequest struct {
	RuleID     string `json:"ruleId"`
	InstanceID string `json:"instanceId"`
	Reason     string `json:"reason" binding:"required,max=500"`
	Duration   int    `json:"duration" binding:"required,min=1"` // 持续时间(分钟)
}

// CreateAlertSilence 创建静默规则
func (h *AlertHandler) CreateAlertSilence(c *gin.Context) {
	var req CreateAlertSilenceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
		return
	}

	username := c.GetString("username")
	if username == "" {
		username = "system"
	}

	now := time.Now()
	silence := &models.AlertSilence{
		Reason:    req.Reason,
		StartTime: now,
		EndTime:   now.Add(time.Duration(req.Duration) * time.Minute),
		CreatedBy: username,
		Active:    true,
	}

	if req.RuleID != "" {
		if uid, err := uuid.Parse(req.RuleID); err == nil {
			silence.RuleID = &uid
		}
	}
	if req.InstanceID != "" {
		if uid, err := uuid.Parse(req.InstanceID); err == nil {
			silence.InstanceID = &uid
		}
	}

	if err := database.DB.Create(silence).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "创建静默规则失败")
		return
	}

	// 重新加载关联
	database.DB.Preload("Rule").Preload("Instance").First(silence, silence.ID)

	response.Success(c, silence.ToResponse())
}

// DeleteAlertSilence 删除静默规则
func (h *AlertHandler) DeleteAlertSilence(c *gin.Context) {
	id := c.Param("id")
	silenceID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的静默规则ID")
		return
	}

	var silence models.AlertSilence
	if err := database.DB.First(&silence, silenceID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "静默规则不存在")
		return
	}

	if err := database.DB.Delete(&silence).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "删除静默规则失败")
		return
	}

	response.Success(c, gin.H{"message": "删除成功"})
}

// EndAlertSilence 提前结束静默
func (h *AlertHandler) EndAlertSilence(c *gin.Context) {
	id := c.Param("id")
	silenceID, err := uuid.Parse(id)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的静默规则ID")
		return
	}

	if err := h.alertService.EndSilence(silenceID); err != nil {
		response.Error(c, http.StatusInternalServerError, "结束静默失败")
		return
	}

	response.Success(c, gin.H{"message": "静默已结束"})
}


// ========== Alert Statistics API ==========

// GetAlertStats 获取告警统计
func (h *AlertHandler) GetAlertStats(c *gin.Context) {
	stats, err := h.alertService.GetAlertStats()
	if err != nil {
		response.Error(c, http.StatusInternalServerError, "获取统计数据失败")
		return
	}

	response.Success(c, stats)
}

// ExportAlerts 导出告警事件为CSV
func (h *AlertHandler) ExportAlerts(c *gin.Context) {
	status := c.Query("status")
	severity := c.Query("severity")
	instanceID := c.Query("instanceId")
	startTime := c.Query("startTime")
	endTime := c.Query("endTime")

	query := database.DB.Model(&models.AlertEvent{}).Preload("Rule")

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if severity != "" {
		query = query.Where("severity = ?", severity)
	}
	if instanceID != "" {
		if uid, err := uuid.Parse(instanceID); err == nil {
			query = query.Where("instance_id = ?", uid)
		}
	}
	if startTime != "" {
		if t, err := time.Parse("2006-01-02", startTime); err == nil {
			query = query.Where("fired_at >= ?", t)
		}
	}
	if endTime != "" {
		if t, err := time.Parse("2006-01-02", endTime); err == nil {
			query = query.Where("fired_at < ?", t.AddDate(0, 0, 1))
		}
	}

	var events []models.AlertEvent
	if err := query.Order("fired_at DESC").Limit(10000).Find(&events).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "获取告警数据失败")
		return
	}

	// 设置CSV响应头
	filename := fmt.Sprintf("alerts_%s.csv", time.Now().Format("20060102_150405"))
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%s", filename))

	// 写入BOM以支持Excel中文显示
	c.Writer.Write([]byte{0xEF, 0xBB, 0xBF})

	writer := csv.NewWriter(c.Writer)
	defer writer.Flush()

	// 写入表头
	headers := []string{"ID", "规则名称", "实例名称", "指标", "当前值", "阈值", "级别", "状态", "触发时间", "恢复时间", "确认人", "确认时间", "关闭人", "关闭时间"}
	writer.Write(headers)

	// 写入数据
	for _, event := range events {
		ruleName := ""
		if event.Rule != nil {
			ruleName = event.Rule.Name
		}

		resolvedAt := ""
		if event.ResolvedAt != nil {
			resolvedAt = event.ResolvedAt.Format("2006-01-02 15:04:05")
		}

		ackedBy := ""
		if event.AckedBy != nil {
			ackedBy = *event.AckedBy
		}
		ackedAt := ""
		if event.AckedAt != nil {
			ackedAt = event.AckedAt.Format("2006-01-02 15:04:05")
		}

		closedBy := ""
		if event.ClosedBy != nil {
			closedBy = *event.ClosedBy
		}
		closedAt := ""
		if event.ClosedAt != nil {
			closedAt = event.ClosedAt.Format("2006-01-02 15:04:05")
		}

		row := []string{
			event.ID.String(),
			ruleName,
			event.InstanceName,
			event.Metric,
			fmt.Sprintf("%.2f", event.Value),
			fmt.Sprintf("%.2f", event.Threshold),
			event.Severity,
			event.Status,
			event.FiredAt.Format("2006-01-02 15:04:05"),
			resolvedAt,
			ackedBy,
			ackedAt,
			closedBy,
			closedAt,
		}
		writer.Write(row)
	}
}


// ========== Email Config API ==========

// GetEmailConfig 获取邮件配置
func (h *AlertHandler) GetEmailConfig(c *gin.Context) {
	var config models.EmailConfig
	if err := database.DB.First(&config).Error; err != nil {
		// 返回空配置
		response.Success(c, gin.H{
			"id":        "",
			"smtpHost":  "",
			"smtpPort":  587,
			"username":  "",
			"fromEmail": "",
			"fromName":  "",
			"enabled":   false,
			"updatedAt": "",
		})
		return
	}

	response.Success(c, config.ToResponse())
}

// UpdateEmailConfigRequest 更新邮件配置请求
type UpdateEmailConfigRequest struct {
	SMTPHost  string `json:"smtpHost" binding:"required"`
	SMTPPort  int    `json:"smtpPort" binding:"required,min=1,max=65535"`
	Username  string `json:"username" binding:"required"`
	Password  string `json:"password"` // 可选，不更新则保留原密码
	FromEmail string `json:"fromEmail" binding:"required,email"`
	FromName  string `json:"fromName"`
	Enabled   *bool  `json:"enabled"`
}

// UpdateEmailConfig 更新邮件配置
func (h *AlertHandler) UpdateEmailConfig(c *gin.Context) {
	var req UpdateEmailConfigRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
		return
	}

	var config models.EmailConfig
	err := database.DB.First(&config).Error
	isNew := err != nil

	config.SMTPHost = req.SMTPHost
	config.SMTPPort = req.SMTPPort
	config.Username = req.Username
	config.FromEmail = req.FromEmail
	config.FromName = req.FromName
	config.UpdatedAt = time.Now()

	if req.Password != "" {
		config.Password = req.Password
	}
	if req.Enabled != nil {
		config.Enabled = *req.Enabled
	}

	if isNew {
		if req.Password == "" {
			response.Error(c, http.StatusBadRequest, "首次配置需要提供密码")
			return
		}
		if err := database.DB.Create(&config).Error; err != nil {
			response.Error(c, http.StatusInternalServerError, "创建邮件配置失败")
			return
		}
	} else {
		if err := database.DB.Save(&config).Error; err != nil {
			response.Error(c, http.StatusInternalServerError, "更新邮件配置失败")
			return
		}
	}

	response.Success(c, config.ToResponse())
}

// TestEmailConfigRequest 测试邮件配置请求
type TestEmailConfigRequest struct {
	ToEmail string `json:"toEmail" binding:"required,email"`
}

// TestEmailConfig 测试邮件配置
func (h *AlertHandler) TestEmailConfig(c *gin.Context) {
	var req TestEmailConfigRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
		return
	}

	var config models.EmailConfig
	if err := database.DB.First(&config).Error; err != nil {
		response.Error(c, http.StatusBadRequest, "请先配置邮件服务器")
		return
	}

	// 发送测试邮件
	err := h.emailService.SendTestEmail(&config, req.ToEmail)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, "发送测试邮件失败: "+err.Error())
		return
	}

	response.Success(c, gin.H{"message": "测试邮件已发送"})
}

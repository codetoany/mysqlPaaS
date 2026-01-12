package services

import (
	"fmt"
	"strings"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// AlertService 告警服务
type AlertService struct {
	db           *gorm.DB
	emailService *EmailService
}

// NewAlertService 创建告警服务实例
func NewAlertService() *AlertService {
	return &AlertService{
		db:           database.DB,
		emailService: NewEmailService(),
	}
}

// SetDB 设置数据库连接（用于测试）
func (s *AlertService) SetDB(db *gorm.DB) {
	s.db = db
}

// SetEmailService 设置邮件服务（用于测试）
func (s *AlertService) SetEmailService(emailService *EmailService) {
	s.emailService = emailService
}

// ========== Rule Evaluation ==========

// EvaluateRule 评估单个规则
// 返回 true 表示触发告警，false 表示正常
func (s *AlertService) EvaluateRule(rule *models.AlertRule, metricValue float64) bool {
	switch rule.Operator {
	case "gt":
		return metricValue > rule.Threshold
	case "lt":
		return metricValue < rule.Threshold
	case "eq":
		return metricValue == rule.Threshold
	default:
		return false
	}
}

// EvaluateCondition 评估条件（纯函数，用于测试）
func EvaluateCondition(operator string, value, threshold float64) bool {
	switch operator {
	case "gt":
		return value > threshold
	case "lt":
		return value < threshold
	case "eq":
		return value == threshold
	default:
		return false
	}
}

// ========== Alert Event Management ==========

// CreateAlertEvent 创建告警事件
func (s *AlertService) CreateAlertEvent(rule *models.AlertRule, instance *models.Instance, value float64) (*models.AlertEvent, error) {
	// 检查是否已存在未恢复的告警
	var existingEvent models.AlertEvent
	err := s.db.Where(
		"rule_id = ? AND instance_id = ? AND status IN ?",
		rule.ID, instance.ID, []string{"firing", "acknowledged"},
	).First(&existingEvent).Error

	if err == nil {
		// 已存在未恢复的告警，不重复创建
		return nil, fmt.Errorf("alert already exists for this rule and instance")
	}

	if err != gorm.ErrRecordNotFound {
		return nil, fmt.Errorf("failed to check existing alert: %w", err)
	}

	// 检查是否被静默
	silenced := s.IsSilenced(rule.ID, instance.ID)

	// 创建新告警事件
	event := &models.AlertEvent{
		RuleID:       rule.ID,
		InstanceID:   instance.ID,
		InstanceName: instance.Name,
		Metric:       rule.Metric,
		Value:        value,
		Threshold:    rule.Threshold,
		Severity:     rule.Severity,
		Status:       "firing",
		FiredAt:      time.Now(),
		Silenced:     silenced,
	}

	if err := s.db.Create(event).Error; err != nil {
		return nil, fmt.Errorf("failed to create alert event: %w", err)
	}

	// 如果未被静默，发送告警邮件
	if !silenced && rule.Recipients != "" {
		recipients := strings.Split(rule.Recipients, ",")
		for i, r := range recipients {
			recipients[i] = strings.TrimSpace(r)
		}
		go s.emailService.SendAlertEmail(event, rule, recipients)
	}

	return event, nil
}

// ResolveAlertEvent 解决告警事件
func (s *AlertService) ResolveAlertEvent(eventID uuid.UUID) error {
	var event models.AlertEvent
	if err := s.db.First(&event, eventID).Error; err != nil {
		return fmt.Errorf("alert event not found: %w", err)
	}

	if event.Status == "resolved" || event.Status == "closed" {
		return nil // 已经解决或关闭
	}

	now := time.Now()
	event.Status = "resolved"
	event.ResolvedAt = &now

	if err := s.db.Save(&event).Error; err != nil {
		return fmt.Errorf("failed to resolve alert event: %w", err)
	}

	// 发送恢复邮件
	if !event.Silenced {
		var rule models.AlertRule
		if err := s.db.First(&rule, event.RuleID).Error; err == nil && rule.Recipients != "" {
			recipients := strings.Split(rule.Recipients, ",")
			for i, r := range recipients {
				recipients[i] = strings.TrimSpace(r)
			}
			go s.emailService.SendRecoveryEmail(&event, &rule, recipients)
		}
	}

	return nil
}

// ResolveAlertsByRuleAndInstance 根据规则和实例解决告警
func (s *AlertService) ResolveAlertsByRuleAndInstance(ruleID, instanceID uuid.UUID) error {
	var events []models.AlertEvent
	if err := s.db.Where(
		"rule_id = ? AND instance_id = ? AND status IN ?",
		ruleID, instanceID, []string{"firing", "acknowledged"},
	).Find(&events).Error; err != nil {
		return err
	}

	for _, event := range events {
		if err := s.ResolveAlertEvent(event.ID); err != nil {
			fmt.Printf("Failed to resolve alert %s: %v\n", event.ID, err)
		}
	}

	return nil
}

// AcknowledgeAlert 确认告警
func (s *AlertService) AcknowledgeAlert(eventID uuid.UUID, username string) error {
	var event models.AlertEvent
	if err := s.db.First(&event, eventID).Error; err != nil {
		return fmt.Errorf("alert event not found: %w", err)
	}

	if event.Status != "firing" {
		return fmt.Errorf("can only acknowledge firing alerts")
	}

	now := time.Now()
	event.Status = "acknowledged"
	event.AckedBy = &username
	event.AckedAt = &now

	return s.db.Save(&event).Error
}

// CloseAlert 关闭告警
func (s *AlertService) CloseAlert(eventID uuid.UUID, username string) error {
	var event models.AlertEvent
	if err := s.db.First(&event, eventID).Error; err != nil {
		return fmt.Errorf("alert event not found: %w", err)
	}

	if event.Status == "closed" {
		return nil
	}

	now := time.Now()
	event.Status = "closed"
	event.ClosedBy = &username
	event.ClosedAt = &now

	return s.db.Save(&event).Error
}

// BatchAcknowledge 批量确认告警
func (s *AlertService) BatchAcknowledge(eventIDs []uuid.UUID, username string) error {
	now := time.Now()
	return s.db.Model(&models.AlertEvent{}).
		Where("id IN ? AND status = ?", eventIDs, "firing").
		Updates(map[string]interface{}{
			"status":   "acknowledged",
			"acked_by": username,
			"acked_at": now,
		}).Error
}

// BatchClose 批量关闭告警
func (s *AlertService) BatchClose(eventIDs []uuid.UUID, username string) error {
	now := time.Now()
	return s.db.Model(&models.AlertEvent{}).
		Where("id IN ? AND status != ?", eventIDs, "closed").
		Updates(map[string]interface{}{
			"status":    "closed",
			"closed_by": username,
			"closed_at": now,
		}).Error
}


// ========== Silence Management ==========

// IsSilenced 检查是否被静默
func (s *AlertService) IsSilenced(ruleID, instanceID uuid.UUID) bool {
	now := time.Now()
	var count int64

	// 检查是否有匹配的活跃静默规则
	s.db.Model(&models.AlertSilence{}).Where(
		"active = ? AND start_time <= ? AND end_time >= ? AND (rule_id IS NULL OR rule_id = ?) AND (instance_id IS NULL OR instance_id = ?)",
		true, now, now, ruleID, instanceID,
	).Count(&count)

	return count > 0
}

// IsSilencedPure 纯函数版本的静默检查（用于测试）
func IsSilencedPure(silences []models.AlertSilence, ruleID, instanceID uuid.UUID, checkTime time.Time) bool {
	for _, silence := range silences {
		if !silence.Active {
			continue
		}
		if checkTime.Before(silence.StartTime) || checkTime.After(silence.EndTime) {
			continue
		}
		// 检查规则匹配
		ruleMatch := silence.RuleID == nil || *silence.RuleID == ruleID
		// 检查实例匹配
		instanceMatch := silence.InstanceID == nil || *silence.InstanceID == instanceID
		
		if ruleMatch && instanceMatch {
			return true
		}
	}
	return false
}

// CreateSilence 创建静默规则
func (s *AlertService) CreateSilence(silence *models.AlertSilence) error {
	return s.db.Create(silence).Error
}

// DeleteSilence 删除静默规则
func (s *AlertService) DeleteSilence(silenceID uuid.UUID) error {
	return s.db.Delete(&models.AlertSilence{}, silenceID).Error
}

// EndSilence 提前结束静默
func (s *AlertService) EndSilence(silenceID uuid.UUID) error {
	return s.db.Model(&models.AlertSilence{}).
		Where("id = ?", silenceID).
		Update("active", false).Error
}

// CleanupExpiredSilences 清理过期的静默规则
func (s *AlertService) CleanupExpiredSilences() error {
	now := time.Now()
	return s.db.Model(&models.AlertSilence{}).
		Where("end_time < ? AND active = ?", now, true).
		Update("active", false).Error
}

// ========== Statistics ==========

// GetAlertStats 获取告警统计
func (s *AlertService) GetAlertStats() (*models.AlertStats, error) {
	stats := &models.AlertStats{
		BySeverity:   make(map[string]int64),
		ByStatus:     make(map[string]int64),
		TopRules:     make([]models.TopAlertRule, 0),
		TopInstances: make([]models.TopAlertInstance, 0),
	}

	// 活跃告警总数
	s.db.Model(&models.AlertEvent{}).
		Where("status IN ?", []string{"firing", "acknowledged"}).
		Count(&stats.TotalActive)

	// 按级别统计
	var severityCounts []struct {
		Severity string
		Count    int64
	}
	s.db.Model(&models.AlertEvent{}).
		Select("severity, count(*) as count").
		Where("status IN ?", []string{"firing", "acknowledged"}).
		Group("severity").
		Scan(&severityCounts)
	for _, sc := range severityCounts {
		stats.BySeverity[sc.Severity] = sc.Count
	}

	// 按状态统计
	var statusCounts []struct {
		Status string
		Count  int64
	}
	s.db.Model(&models.AlertEvent{}).
		Select("status, count(*) as count").
		Group("status").
		Scan(&statusCounts)
	for _, sc := range statusCounts {
		stats.ByStatus[sc.Status] = sc.Count
	}

	// 今日告警数
	today := time.Now().Truncate(24 * time.Hour)
	s.db.Model(&models.AlertEvent{}).
		Where("fired_at >= ?", today).
		Count(&stats.TodayCount)

	// 本周告警数
	weekAgo := time.Now().AddDate(0, 0, -7)
	s.db.Model(&models.AlertEvent{}).
		Where("fired_at >= ?", weekAgo).
		Count(&stats.WeekCount)

	// Top 5 告警规则
	var topRules []struct {
		RuleID   uuid.UUID
		RuleName string
		Count    int64
	}
	s.db.Model(&models.AlertEvent{}).
		Select("alert_events.rule_id, alert_rules.name as rule_name, count(*) as count").
		Joins("LEFT JOIN alert_rules ON alert_events.rule_id = alert_rules.id").
		Where("alert_events.fired_at >= ?", weekAgo).
		Group("alert_events.rule_id, alert_rules.name").
		Order("count DESC").
		Limit(5).
		Scan(&topRules)
	for _, tr := range topRules {
		stats.TopRules = append(stats.TopRules, models.TopAlertRule{
			RuleID:   tr.RuleID.String(),
			RuleName: tr.RuleName,
			Count:    tr.Count,
		})
	}

	// Top 5 告警实例
	var topInstances []struct {
		InstanceID   uuid.UUID
		InstanceName string
		Count        int64
	}
	s.db.Model(&models.AlertEvent{}).
		Select("instance_id, instance_name, count(*) as count").
		Where("fired_at >= ?", weekAgo).
		Group("instance_id, instance_name").
		Order("count DESC").
		Limit(5).
		Scan(&topInstances)
	for _, ti := range topInstances {
		stats.TopInstances = append(stats.TopInstances, models.TopAlertInstance{
			InstanceID:   ti.InstanceID.String(),
			InstanceName: ti.InstanceName,
			Count:        ti.Count,
		})
	}

	return stats, nil
}

// ========== Query Helpers ==========

// GetFiringAlerts 获取正在触发的告警
func (s *AlertService) GetFiringAlerts(ruleID, instanceID uuid.UUID) ([]models.AlertEvent, error) {
	var events []models.AlertEvent
	query := s.db.Where("status IN ?", []string{"firing", "acknowledged"})
	
	if ruleID != uuid.Nil {
		query = query.Where("rule_id = ?", ruleID)
	}
	if instanceID != uuid.Nil {
		query = query.Where("instance_id = ?", instanceID)
	}
	
	err := query.Find(&events).Error
	return events, err
}

// HasFiringAlert 检查是否存在未恢复的告警
func (s *AlertService) HasFiringAlert(ruleID, instanceID uuid.UUID) bool {
	var count int64
	s.db.Model(&models.AlertEvent{}).
		Where("rule_id = ? AND instance_id = ? AND status IN ?",
			ruleID, instanceID, []string{"firing", "acknowledged"}).
		Count(&count)
	return count > 0
}

// HasFiringAlertPure 纯函数版本（用于测试）
func HasFiringAlertPure(events []models.AlertEvent, ruleID, instanceID uuid.UUID) bool {
	for _, event := range events {
		if event.RuleID == ruleID && event.InstanceID == instanceID {
			if event.Status == "firing" || event.Status == "acknowledged" {
				return true
			}
		}
	}
	return false
}

// GetEnabledRules 获取所有启用的规则
func (s *AlertService) GetEnabledRules() ([]models.AlertRule, error) {
	var rules []models.AlertRule
	err := s.db.Where("enabled = ?", true).Find(&rules).Error
	return rules, err
}

// GetRuleInstances 获取规则适用的实例
func (s *AlertService) GetRuleInstances(rule *models.AlertRule) ([]models.Instance, error) {
	var instances []models.Instance
	
	if rule.InstanceIDs == "" {
		// 适用于所有运行中的实例
		err := s.db.Where("status = ?", "running").Find(&instances).Error
		return instances, err
	}
	
	// 适用于指定实例
	ids := strings.Split(rule.InstanceIDs, ",")
	uuids := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if u, err := uuid.Parse(id); err == nil {
			uuids = append(uuids, u)
		}
	}
	
	err := s.db.Where("id IN ? AND status = ?", uuids, "running").Find(&instances).Error
	return instances, err
}

package models

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// AlertRule 告警规则模型
type AlertRule struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name        string         `gorm:"size:100;not null" json:"name"`
	Description string         `gorm:"size:500" json:"description"`
	Metric      string         `gorm:"size:50;not null" json:"metric"`   // cpu, memory, disk, connections, replication_lag, slow_queries
	Operator    string         `gorm:"size:10;not null" json:"operator"` // gt, lt, eq
	Threshold   float64        `gorm:"not null" json:"threshold"`
	Duration    int            `gorm:"not null;default:5" json:"duration"` // 持续时间(分钟)
	Severity    string         `gorm:"size:20;not null" json:"severity"`   // critical, warning, info
	InstanceIDs string         `gorm:"type:text" json:"instanceIds"`       // 逗号分隔的实例ID，空表示全部
	Recipients  string         `gorm:"type:text" json:"recipients"`        // 逗号分隔的邮箱
	Enabled     bool           `gorm:"default:true" json:"enabled"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定表名
func (AlertRule) TableName() string {
	return "alert_rules"
}

// AlertEvent 告警事件模型
type AlertEvent struct {
	ID           uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	RuleID       uuid.UUID      `gorm:"type:uuid;not null;index" json:"ruleId"`
	Rule         *AlertRule     `gorm:"foreignKey:RuleID" json:"rule,omitempty"`
	InstanceID   uuid.UUID      `gorm:"type:uuid;not null;index" json:"instanceId"`
	Instance     *Instance      `gorm:"foreignKey:InstanceID" json:"instance,omitempty"`
	InstanceName string         `gorm:"size:100" json:"instanceName"`
	Metric       string         `gorm:"size:50" json:"metric"`
	Value        float64        `json:"value"`
	Threshold    float64        `json:"threshold"`
	Severity     string         `gorm:"size:20" json:"severity"`
	Status       string         `gorm:"size:20;default:'firing';index" json:"status"` // firing, resolved, acknowledged, closed
	FiredAt      time.Time      `gorm:"index" json:"firedAt"`
	ResolvedAt   *time.Time     `json:"resolvedAt,omitempty"`
	AckedBy      *string        `gorm:"size:100" json:"ackedBy,omitempty"`
	AckedAt      *time.Time     `json:"ackedAt,omitempty"`
	ClosedBy     *string        `gorm:"size:100" json:"closedBy,omitempty"`
	ClosedAt     *time.Time     `json:"closedAt,omitempty"`
	Silenced     bool           `gorm:"default:false" json:"silenced"`
	CreatedAt    time.Time      `json:"createdAt"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定表名
func (AlertEvent) TableName() string {
	return "alert_events"
}

// AlertSilence 告警静默模型
type AlertSilence struct {
	ID         uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	RuleID     *uuid.UUID     `gorm:"type:uuid;index" json:"ruleId,omitempty"`     // 可选，指定规则
	Rule       *AlertRule     `gorm:"foreignKey:RuleID" json:"rule,omitempty"`
	InstanceID *uuid.UUID     `gorm:"type:uuid;index" json:"instanceId,omitempty"` // 可选，指定实例
	Instance   *Instance      `gorm:"foreignKey:InstanceID" json:"instance,omitempty"`
	Reason     string         `gorm:"size:500" json:"reason"`
	StartTime  time.Time      `json:"startTime"`
	EndTime    time.Time      `json:"endTime"`
	CreatedBy  string         `gorm:"size:100" json:"createdBy"`
	Active     bool           `gorm:"default:true;index" json:"active"`
	CreatedAt  time.Time      `json:"createdAt"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定表名
func (AlertSilence) TableName() string {
	return "alert_silences"
}

// EmailConfig 邮件配置模型
type EmailConfig struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SMTPHost  string    `gorm:"size:100;not null" json:"smtpHost"`
	SMTPPort  int       `gorm:"not null;default:587" json:"smtpPort"`
	Username  string    `gorm:"size:100;not null" json:"username"`
	Password  string    `gorm:"size:200;not null" json:"-"` // 不返回密码
	FromEmail string    `gorm:"size:100;not null" json:"fromEmail"`
	FromName  string    `gorm:"size:100" json:"fromName"`
	Enabled   bool      `gorm:"default:true" json:"enabled"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// TableName 指定表名
func (EmailConfig) TableName() string {
	return "email_config"
}


// ========== Response Structures ==========

// AlertRuleResponse 告警规则响应结构
type AlertRuleResponse struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Metric      string   `json:"metric"`
	Operator    string   `json:"operator"`
	Threshold   float64  `json:"threshold"`
	Duration    int      `json:"duration"`
	Severity    string   `json:"severity"`
	InstanceIDs []string `json:"instanceIds"`
	Recipients  []string `json:"recipients"`
	Enabled     bool     `json:"enabled"`
	CreatedAt   string   `json:"createdAt"`
	UpdatedAt   string   `json:"updatedAt"`
}

// ToResponse 转换为响应格式
func (r *AlertRule) ToResponse() *AlertRuleResponse {
	instanceIDs := []string{}
	if r.InstanceIDs != "" {
		instanceIDs = splitAndTrim(r.InstanceIDs)
	}

	recipients := []string{}
	if r.Recipients != "" {
		recipients = splitAndTrim(r.Recipients)
	}

	return &AlertRuleResponse{
		ID:          r.ID.String(),
		Name:        r.Name,
		Description: r.Description,
		Metric:      r.Metric,
		Operator:    r.Operator,
		Threshold:   r.Threshold,
		Duration:    r.Duration,
		Severity:    r.Severity,
		InstanceIDs: instanceIDs,
		Recipients:  recipients,
		Enabled:     r.Enabled,
		CreatedAt:   r.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:   r.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// AlertEventResponse 告警事件响应结构
type AlertEventResponse struct {
	ID           string  `json:"id"`
	RuleID       string  `json:"ruleId"`
	RuleName     string  `json:"ruleName"`
	InstanceID   string  `json:"instanceId"`
	InstanceName string  `json:"instanceName"`
	Metric       string  `json:"metric"`
	Value        float64 `json:"value"`
	Threshold    float64 `json:"threshold"`
	Severity     string  `json:"severity"`
	Status       string  `json:"status"`
	FiredAt      string  `json:"firedAt"`
	ResolvedAt   *string `json:"resolvedAt,omitempty"`
	AckedBy      *string `json:"ackedBy,omitempty"`
	AckedAt      *string `json:"ackedAt,omitempty"`
	ClosedBy     *string `json:"closedBy,omitempty"`
	ClosedAt     *string `json:"closedAt,omitempty"`
	Silenced     bool    `json:"silenced"`
	CreatedAt    string  `json:"createdAt"`
}

// ToResponse 转换为响应格式
func (e *AlertEvent) ToResponse() *AlertEventResponse {
	resp := &AlertEventResponse{
		ID:           e.ID.String(),
		RuleID:       e.RuleID.String(),
		InstanceID:   e.InstanceID.String(),
		InstanceName: e.InstanceName,
		Metric:       e.Metric,
		Value:        e.Value,
		Threshold:    e.Threshold,
		Severity:     e.Severity,
		Status:       e.Status,
		FiredAt:      e.FiredAt.Format("2006-01-02 15:04:05"),
		Silenced:     e.Silenced,
		CreatedAt:    e.CreatedAt.Format("2006-01-02 15:04:05"),
	}

	if e.Rule != nil {
		resp.RuleName = e.Rule.Name
	}

	if e.ResolvedAt != nil {
		t := e.ResolvedAt.Format("2006-01-02 15:04:05")
		resp.ResolvedAt = &t
	}
	if e.AckedBy != nil {
		resp.AckedBy = e.AckedBy
	}
	if e.AckedAt != nil {
		t := e.AckedAt.Format("2006-01-02 15:04:05")
		resp.AckedAt = &t
	}
	if e.ClosedBy != nil {
		resp.ClosedBy = e.ClosedBy
	}
	if e.ClosedAt != nil {
		t := e.ClosedAt.Format("2006-01-02 15:04:05")
		resp.ClosedAt = &t
	}

	return resp
}

// AlertSilenceResponse 告警静默响应结构
type AlertSilenceResponse struct {
	ID           string  `json:"id"`
	RuleID       *string `json:"ruleId,omitempty"`
	RuleName     *string `json:"ruleName,omitempty"`
	InstanceID   *string `json:"instanceId,omitempty"`
	InstanceName *string `json:"instanceName,omitempty"`
	Reason       string  `json:"reason"`
	StartTime    string  `json:"startTime"`
	EndTime      string  `json:"endTime"`
	CreatedBy    string  `json:"createdBy"`
	Active       bool    `json:"active"`
	CreatedAt    string  `json:"createdAt"`
}

// ToResponse 转换为响应格式
func (s *AlertSilence) ToResponse() *AlertSilenceResponse {
	resp := &AlertSilenceResponse{
		ID:        s.ID.String(),
		Reason:    s.Reason,
		StartTime: s.StartTime.Format("2006-01-02 15:04:05"),
		EndTime:   s.EndTime.Format("2006-01-02 15:04:05"),
		CreatedBy: s.CreatedBy,
		Active:    s.Active,
		CreatedAt: s.CreatedAt.Format("2006-01-02 15:04:05"),
	}

	if s.RuleID != nil {
		id := s.RuleID.String()
		resp.RuleID = &id
	}
	if s.Rule != nil {
		resp.RuleName = &s.Rule.Name
	}
	if s.InstanceID != nil {
		id := s.InstanceID.String()
		resp.InstanceID = &id
	}
	if s.Instance != nil {
		resp.InstanceName = &s.Instance.Name
	}

	return resp
}

// EmailConfigResponse 邮件配置响应结构
type EmailConfigResponse struct {
	ID        string `json:"id"`
	SMTPHost  string `json:"smtpHost"`
	SMTPPort  int    `json:"smtpPort"`
	Username  string `json:"username"`
	FromEmail string `json:"fromEmail"`
	FromName  string `json:"fromName"`
	Enabled   bool   `json:"enabled"`
	UpdatedAt string `json:"updatedAt"`
}

// ToResponse 转换为响应格式
func (c *EmailConfig) ToResponse() *EmailConfigResponse {
	return &EmailConfigResponse{
		ID:        c.ID.String(),
		SMTPHost:  c.SMTPHost,
		SMTPPort:  c.SMTPPort,
		Username:  c.Username,
		FromEmail: c.FromEmail,
		FromName:  c.FromName,
		Enabled:   c.Enabled,
		UpdatedAt: c.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// AlertStats 告警统计结构
type AlertStats struct {
	TotalActive    int64            `json:"totalActive"`
	BySeverity     map[string]int64 `json:"bySeverity"`
	ByStatus       map[string]int64 `json:"byStatus"`
	TodayCount     int64            `json:"todayCount"`
	WeekCount      int64            `json:"weekCount"`
	TopRules       []TopAlertRule   `json:"topRules"`
	TopInstances   []TopAlertInstance `json:"topInstances"`
}

// TopAlertRule 告警最多的规则
type TopAlertRule struct {
	RuleID   string `json:"ruleId"`
	RuleName string `json:"ruleName"`
	Count    int64  `json:"count"`
}

// TopAlertInstance 告警最多的实例
type TopAlertInstance struct {
	InstanceID   string `json:"instanceId"`
	InstanceName string `json:"instanceName"`
	Count        int64  `json:"count"`
}

// ========== Helper Functions ==========

// splitAndTrim 分割字符串并去除空白
func splitAndTrim(s string) []string {
	parts := strings.Split(s, ",")
	result := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			result = append(result, p)
		}
	}
	return result
}

// JoinStrings 连接字符串数组
func JoinStrings(arr []string) string {
	return strings.Join(arr, ",")
}

// ========== Validation Constants ==========

// ValidMetrics 有效的监控指标
var ValidMetrics = []string{"cpu", "memory", "disk", "connections", "replication_lag", "slow_queries"}

// ValidOperators 有效的比较运算符
var ValidOperators = []string{"gt", "lt", "eq"}

// ValidSeverities 有效的告警级别
var ValidSeverities = []string{"critical", "warning", "info"}

// ValidStatuses 有效的告警状态
var ValidStatuses = []string{"firing", "resolved", "acknowledged", "closed"}

// IsValidMetric 检查指标是否有效
func IsValidMetric(metric string) bool {
	for _, m := range ValidMetrics {
		if m == metric {
			return true
		}
	}
	return false
}

// IsValidOperator 检查运算符是否有效
func IsValidOperator(op string) bool {
	for _, o := range ValidOperators {
		if o == op {
			return true
		}
	}
	return false
}

// IsValidSeverity 检查告警级别是否有效
func IsValidSeverity(severity string) bool {
	for _, s := range ValidSeverities {
		if s == severity {
			return true
		}
	}
	return false
}

// IsValidStatus 检查告警状态是否有效
func IsValidStatus(status string) bool {
	for _, s := range ValidStatuses {
		if s == status {
			return true
		}
	}
	return false
}

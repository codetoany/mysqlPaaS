package models

import (
	"database/sql/driver"
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// UpgradeTaskStatus 升级任务状态
const (
	UpgradeStatusPending    = "pending"
	UpgradeStatusRunning    = "running"
	UpgradeStatusCompleted  = "completed"
	UpgradeStatusFailed     = "failed"
	UpgradeStatusRolledBack = "rolled_back"
)

// UpgradeStepStatus 升级步骤状态
const (
	StepStatusPending   = "pending"
	StepStatusRunning   = "running"
	StepStatusCompleted = "completed"
	StepStatusFailed    = "failed"
	StepStatusSkipped   = "skipped"
)

// ReplicationRelationStatus 复制关系状态
const (
	ReplicationActive  = "active"
	ReplicationPaused  = "paused"
	ReplicationBroken  = "broken"
	ReplicationRemoved = "removed"
)

// ReplicationStatusType 复制状态类型
const (
	ReplicationStatusNormal  = "normal"
	ReplicationStatusLagging = "lagging"
	ReplicationStatusBroken  = "broken"
)

// UpgradeStepNames 升级步骤名称
var UpgradeStepNames = []string{
	"配置主库",
	"创建复制用户",
	"创建从库容器",
	"导出主库数据",
	"导入从库数据",
	"启动复制",
	"验证复制状态",
}

// UpgradeTask 升级任务
type UpgradeTask struct {
	ID           uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	MasterID     uuid.UUID      `gorm:"type:uuid;not null" json:"masterId"`
	SlaveID      *uuid.UUID     `gorm:"type:uuid" json:"slaveId"`
	Status       string         `gorm:"size:20;default:'pending'" json:"status"`
	CurrentStep  int            `gorm:"default:0" json:"currentStep"`
	TotalSteps   int            `gorm:"default:7" json:"totalSteps"`
	Progress     int            `gorm:"default:0" json:"progress"`
	ErrorMessage string         `gorm:"type:text" json:"errorMessage,omitempty"`
	Config       UpgradeConfig  `gorm:"type:jsonb" json:"config"`
	CreatedBy    string         `gorm:"size:100" json:"createdBy"`
	StartedAt    *time.Time     `json:"startedAt,omitempty"`
	CompletedAt  *time.Time     `json:"completedAt,omitempty"`
	CreatedAt    time.Time      `json:"createdAt"`
	UpdatedAt    time.Time      `json:"-"`
	Steps        []UpgradeStep  `gorm:"foreignKey:TaskID" json:"steps,omitempty"`
	Master       *Instance      `gorm:"foreignKey:MasterID" json:"master,omitempty"`
	Slave        *Instance      `gorm:"foreignKey:SlaveID" json:"slave,omitempty"`
}

// TableName 指定表名
func (UpgradeTask) TableName() string {
	return "upgrade_tasks"
}

// CalculateProgress 计算进度百分比
func (t *UpgradeTask) CalculateProgress() int {
	if t.TotalSteps == 0 {
		return 0
	}
	return (t.CurrentStep * 100) / t.TotalSteps
}

// UpgradeStep 升级步骤
type UpgradeStep struct {
	ID        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TaskID    uuid.UUID  `gorm:"type:uuid;not null" json:"taskId"`
	StepNum   int        `gorm:"not null" json:"stepNum"`
	Name      string     `gorm:"size:100;not null" json:"name"`
	Status    string     `gorm:"size:20;default:'pending'" json:"status"`
	Message   string     `gorm:"type:text" json:"message,omitempty"`
	StartedAt *time.Time `json:"startedAt,omitempty"`
	EndedAt   *time.Time `json:"endedAt,omitempty"`
}

// TableName 指定表名
func (UpgradeStep) TableName() string {
	return "upgrade_steps"
}

// UpgradeConfig 升级配置
type UpgradeConfig struct {
	SlaveCPU      int    `json:"slaveCpu"`
	SlaveMemory   int    `json:"slaveMemory"`   // MB
	SlaveStorage  int64  `json:"slaveStorage"`  // bytes
	SlaveReadOnly bool   `json:"slaveReadOnly"`
	SlaveName     string `json:"slaveName"`
}

// Scan 实现 sql.Scanner 接口
func (c *UpgradeConfig) Scan(value interface{}) error {
	if value == nil {
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	return json.Unmarshal(bytes, c)
}

// Value 实现 driver.Valuer 接口
func (c UpgradeConfig) Value() (driver.Value, error) {
	return json.Marshal(c)
}

// GenerateSlaveName 生成从库名称
func GenerateSlaveName(masterName string) string {
	return masterName + "-slave"
}

// ReplicationRelation 主从关系
type ReplicationRelation struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	MasterID        uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_master_slave" json:"masterId"`
	SlaveID         uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_master_slave" json:"slaveId"`
	Status          string    `gorm:"size:20;default:'active'" json:"status"`
	ReplicationUser string    `gorm:"size:100" json:"replicationUser"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"-"`
	Master          *Instance `gorm:"foreignKey:MasterID" json:"master,omitempty"`
	Slave           *Instance `gorm:"foreignKey:SlaveID" json:"slave,omitempty"`
}

// TableName 指定表名
func (ReplicationRelation) TableName() string {
	return "replication_relations"
}

// ReplicationStatus 复制状态（定期更新）
type ReplicationStatus struct {
	ID                  uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SlaveID             uuid.UUID  `gorm:"type:uuid;not null;uniqueIndex" json:"slaveId"`
	SlaveIORunning      bool       `json:"slaveIORunning"`
	SlaveSQLRunning     bool       `json:"slaveSQLRunning"`
	SecondsBehindMaster *int       `json:"secondsBehindMaster"`
	LastError           string     `gorm:"type:text" json:"lastError,omitempty"`
	LastCheckedAt       *time.Time `json:"lastCheckedAt,omitempty"`
	CreatedAt           time.Time  `json:"createdAt"`
	UpdatedAt           time.Time  `json:"-"`
	Slave               *Instance  `gorm:"foreignKey:SlaveID" json:"slave,omitempty"`
}

// TableName 指定表名
func (ReplicationStatus) TableName() string {
	return "replication_status"
}

// GetStatusType 获取复制状态类型
// normal: IO和SQL线程都运行且延迟小于阈值
// lagging: 线程运行但延迟超过阈值
// broken: 任一线程未运行
func (s *ReplicationStatus) GetStatusType(lagThreshold int) string {
	if !s.SlaveIORunning || !s.SlaveSQLRunning {
		return ReplicationStatusBroken
	}
	if s.SecondsBehindMaster != nil && *s.SecondsBehindMaster >= lagThreshold {
		return ReplicationStatusLagging
	}
	return ReplicationStatusNormal
}

// PrerequisiteCheck 前置检查项
type PrerequisiteCheck struct {
	Name    string `json:"name"`
	Passed  bool   `json:"passed"`
	Message string `json:"message"`
	AutoFix bool   `json:"autoFix,omitempty"`
}

// PrerequisiteResult 前置检查结果
type PrerequisiteResult struct {
	CanUpgrade bool                `json:"canUpgrade"`
	Checks     []PrerequisiteCheck `json:"checks"`
}

// UpgradeRequest 升级请求
type UpgradeRequest struct {
	SlaveCPU      int   `json:"slaveCpu" binding:"required,min=1"`
	SlaveMemory   int   `json:"slaveMemory" binding:"required,min=512"`
	SlaveStorage  int64 `json:"slaveStorage" binding:"required,min=1073741824"` // 最小 1GB
	SlaveReadOnly bool  `json:"slaveReadOnly"`
}

// ReplicationStatusResponse 复制状态响应
type ReplicationStatusResponse struct {
	SlaveIORunning      bool   `json:"slaveIORunning"`
	SlaveSQLRunning     bool   `json:"slaveSQLRunning"`
	SecondsBehindMaster *int   `json:"secondsBehindMaster"`
	LastError           string `json:"lastError,omitempty"`
	LastCheckedAt       string `json:"lastCheckedAt,omitempty"`
	Status              string `json:"status"` // normal, lagging, broken
}

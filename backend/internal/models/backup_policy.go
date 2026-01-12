package models

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

// BackupPolicy 备份策略模型
type BackupPolicy struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name          string     `gorm:"size:100;not null" json:"name"`
	InstanceID    uuid.UUID  `gorm:"type:uuid;not null" json:"instanceId"`
	Instance      *Instance  `gorm:"foreignKey:InstanceID" json:"instance,omitempty"`
	Schedule      string     `gorm:"size:100;not null" json:"schedule"`           // cron 表达式，如 "0 2 * * *" 表示每天凌晨2点
	Type          string     `gorm:"size:20;not null;default:'full'" json:"type"` // full, incremental
	RetentionDays int        `gorm:"default:7" json:"retentionDays"`
	Enabled       bool       `gorm:"default:true" json:"enabled"`
	LastRun       *time.Time `json:"lastRun"`
	NextRun       *time.Time `json:"nextRun"`
	CreatorID     *uuid.UUID `gorm:"type:uuid" json:"creatorId"`
	Creator       *User      `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	CreatedAt     time.Time  `json:"created"`
	UpdatedAt     time.Time  `json:"-"`
}

// TableName 指定表名
func (BackupPolicy) TableName() string {
	return "backup_policies"
}

// BackupPolicyResponse 备份策略响应结构
type BackupPolicyResponse struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	InstanceID   string `json:"instanceId"`
	InstanceName string `json:"instanceName"`
	Schedule     string `json:"schedule"`
	Type         string `json:"type"`
	Retention    string `json:"retention"`
	Enabled      bool   `json:"enabled"`
	LastRun      string `json:"lastRun"`
	NextRun      string `json:"nextRun"`
	Created      string `json:"created"`
}

// ToResponse 转换为响应格式
func (p *BackupPolicy) ToResponse() *BackupPolicyResponse {
	resp := &BackupPolicyResponse{
		ID:        p.ID.String(),
		Name:      p.Name,
		Schedule:  p.Schedule,
		Type:      p.Type,
		Retention: fmt.Sprintf("%d 天", p.RetentionDays),
		Enabled:   p.Enabled,
		Created:   p.CreatedAt.Format("2006-01-02 15:04:05"),
	}

	if p.Instance != nil {
		resp.InstanceID = p.Instance.ID.String()
		resp.InstanceName = p.Instance.Name
	} else {
		resp.InstanceID = p.InstanceID.String()
	}

	if p.LastRun != nil {
		resp.LastRun = p.LastRun.Format("2006-01-02 15:04:05")
	}

	if p.NextRun != nil {
		resp.NextRun = p.NextRun.Format("2006-01-02 15:04:05")
	}

	return resp
}

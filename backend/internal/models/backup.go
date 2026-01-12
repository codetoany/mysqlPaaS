package models

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

// Backup 备份模型
type Backup struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name          string     `gorm:"size:100;not null" json:"name"`
	InstanceID    uuid.UUID  `gorm:"type:uuid;not null" json:"instanceId"`
	Instance      *Instance  `gorm:"foreignKey:InstanceID" json:"instance,omitempty"`
	Type          string     `gorm:"size:20;not null" json:"type"`             // full, incremental
	Status        string     `gorm:"size:20;default:'creating'" json:"status"` // creating, completed, failed
	Size          int64      `json:"size"`                                     // bytes
	RetentionDays int        `gorm:"default:7" json:"retentionDays"`
	FilePath      string     `gorm:"size:500" json:"filePath"`
	CreatorID     *uuid.UUID `gorm:"type:uuid" json:"creatorId"`
	Creator       *User      `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	CreatedAt     time.Time  `json:"created"`
	ExpiresAt     *time.Time `json:"expiresAt"`
}

// TableName 指定表名
func (Backup) TableName() string {
	return "backups"
}

// BackupResponse 备份响应结构
type BackupResponse struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	InstanceID   string `json:"instanceId"`
	InstanceName string `json:"instance"`
	Type         string `json:"type"`
	Status       string `json:"status"`
	Size         string `json:"size"`
	Created      string `json:"created"`
	Creator      string `json:"creator"`
	Retention    string `json:"retention"`
	FilePath     string `json:"filePath"`
}

// ToResponse 转换为响应格式
func (b *Backup) ToResponse() *BackupResponse {
	resp := &BackupResponse{
		ID:        b.ID.String(),
		Name:      b.Name,
		Type:      b.Type,
		Status:    b.Status,
		Size:      formatBytes(b.Size),
		Created:   b.CreatedAt.Format("2006-01-02 15:04:05"),
		Retention: fmt.Sprintf("%d 天", b.RetentionDays),
		FilePath:  b.FilePath,
	}

	if b.Instance != nil {
		resp.InstanceID = b.Instance.ID.String()
		resp.InstanceName = b.Instance.Name
	}

	if b.Creator != nil {
		resp.Creator = b.Creator.Name
	}

	return resp
}

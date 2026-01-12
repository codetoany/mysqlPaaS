package models

import (
	"database/sql/driver"
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// AuditLog 审计日志模型
type AuditLog struct {
	ID           uuid.UUID       `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID       *uuid.UUID      `gorm:"type:uuid" json:"userId"`
	User         *User           `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Action       string          `gorm:"size:50;not null" json:"action"` // create, update, delete, login, logout, execute
	ResourceType string          `gorm:"size:50" json:"resourceType"`    // instance, backup, user, group
	ResourceID   *uuid.UUID      `gorm:"type:uuid" json:"resourceId"`
	ResourceName string          `gorm:"size:200" json:"resourceName"`
	Details      json.RawMessage `gorm:"type:jsonb" json:"details"`
	IPAddress    string          `gorm:"size:45" json:"ipAddress"`
	UserAgent    string          `gorm:"type:text" json:"userAgent"`
	CreatedAt    time.Time       `json:"timestamp"`
}

// TableName 指定表名
func (AuditLog) TableName() string {
	return "audit_logs"
}

// Notification 通知模型
type Notification struct {
	ID        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    *uuid.UUID `gorm:"type:uuid" json:"userId"`
	User      *User      `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Title     string     `gorm:"size:200;not null" json:"title"`
	Message   string     `gorm:"type:text;not null" json:"message"`
	Type      string     `gorm:"size:50" json:"type"`                    // instance, backup, resource, security, system
	Status    string     `gorm:"size:20;default:'unread'" json:"status"` // read, unread
	CreatedAt time.Time  `json:"created"`
}

// TableName 指定表名
func (Notification) TableName() string {
	return "notifications"
}

// SQLHistory SQL查询历史模型
type SQLHistory struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	InstanceID    uuid.UUID  `gorm:"type:uuid;not null" json:"instanceId"`
	Instance      *Instance  `gorm:"foreignKey:InstanceID" json:"instance,omitempty"`
	UserID        *uuid.UUID `gorm:"type:uuid" json:"userId"`
	User          *User      `gorm:"foreignKey:UserID" json:"user,omitempty"`
	SQLText       string     `gorm:"type:text;not null" json:"sql"`
	ExecutionTime float64    `json:"executionTime"`         // milliseconds
	Status        string     `gorm:"size:20" json:"status"` // success, failed
	ErrorMessage  string     `gorm:"type:text" json:"errorMessage"`
	CreatedAt     time.Time  `json:"created"`
}

// TableName 指定表名
func (SQLHistory) TableName() string {
	return "sql_history"
}

// SystemConfig 系统配置模型
type SystemConfig struct {
	Key         string          `gorm:"primaryKey;size:100" json:"key"`
	Value       json.RawMessage `gorm:"type:jsonb;not null" json:"value"`
	Description string          `gorm:"type:text" json:"description"`
	UpdatedAt   time.Time       `json:"updatedAt"`
}

// TableName 指定表名
func (SystemConfig) TableName() string {
	return "system_config"
}

// ConfigValue 配置值结构
type ConfigValue map[string]interface{}

// Scan 实现 sql.Scanner 接口
func (c *ConfigValue) Scan(value interface{}) error {
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	return json.Unmarshal(bytes, c)
}

// Value 实现 driver.Valuer 接口
func (c ConfigValue) Value() (driver.Value, error) {
	return json.Marshal(c)
}

package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// IPWhitelist IP白名单模型
type IPWhitelist struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	InstanceID  uuid.UUID      `gorm:"type:uuid;not null;index" json:"instanceId"`
	Instance    *Instance      `gorm:"foreignKey:InstanceID" json:"-"`
	IP          string         `gorm:"size:50;not null" json:"ip"`          // IP地址或CIDR格式，如 192.168.1.1 或 192.168.1.0/24
	Type        string         `gorm:"size:20;default:'whitelist'" json:"type"` // whitelist(白名单) 或 blacklist(黑名单)
	Description string         `gorm:"size:255" json:"description"`         // 备注说明
	CreatorID   *uuid.UUID     `gorm:"type:uuid" json:"creatorId"`
	Creator     *User          `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"-"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定表名
func (IPWhitelist) TableName() string {
	return "ip_whitelists"
}

// IPWhitelistResponse 白名单响应结构
type IPWhitelistResponse struct {
	ID          string `json:"id"`
	IP          string `json:"ip"`
	Type        string `json:"type"`
	Description string `json:"description"`
	Creator     string `json:"creator"`
	CreatedAt   string `json:"createdAt"`
}

// ToResponse 转换为响应格式
func (w *IPWhitelist) ToResponse() *IPWhitelistResponse {
	resp := &IPWhitelistResponse{
		ID:          w.ID.String(),
		IP:          w.IP,
		Type:        w.Type,
		Description: w.Description,
		CreatedAt:   w.CreatedAt.Format("2006-01-02 15:04:05"),
	}
	if w.Creator != nil {
		resp.Creator = w.Creator.Name
	}
	return resp
}

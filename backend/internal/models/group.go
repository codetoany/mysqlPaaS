package models

import (
	"time"

	"github.com/google/uuid"
)

// Group 组模型
type Group struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name         string    `gorm:"uniqueIndex;size:100;not null" json:"name"`
	Description  string    `gorm:"type:text" json:"description"`
	MaxInstances int       `gorm:"default:10" json:"maxInstances"`
	MaxStorage   int64     `gorm:"default:107374182400" json:"maxStorage"` // 100GB in bytes
	Status       string    `gorm:"size:20;default:'active'" json:"status"`
	CreatedAt    time.Time `json:"created"`
	UpdatedAt    time.Time `json:"-"`
}

// TableName 指定表名
func (Group) TableName() string {
	return "groups"
}

// GroupResponse 组响应结构
type GroupResponse struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Instances   int    `json:"instances"`
	Members     int    `json:"members"`
	Storage     string `json:"storage"`
	Status      string `json:"status"`
	Created     string `json:"created"`
}

// ToResponse 转换为响应格式
func (g *Group) ToResponse(instances, members int, storage string) *GroupResponse {
	return &GroupResponse{
		ID:          g.ID.String(),
		Name:        g.Name,
		Description: g.Description,
		Instances:   instances,
		Members:     members,
		Storage:     storage,
		Status:      g.Status,
		Created:     g.CreatedAt.Format("2006-01-02 15:04:05"),
	}
}

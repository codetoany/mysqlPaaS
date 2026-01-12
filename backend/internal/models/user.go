package models

import (
	"time"

	"github.com/google/uuid"
)

// User 用户模型
type User struct {
	ID          uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Username    string     `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password    string     `gorm:"size:255;not null" json:"-"`
	Name        string     `gorm:"size:100;not null" json:"name"`
	Email       string     `gorm:"uniqueIndex;size:100;not null" json:"email"`
	Role        string     `gorm:"size:20;not null;default:'member'" json:"role"` // system_admin, group_admin, member
	GroupID     *uuid.UUID `gorm:"type:uuid" json:"groupId"`
	Group       *Group     `gorm:"foreignKey:GroupID" json:"group,omitempty"`
	Status      string     `gorm:"size:20;default:'active'" json:"status"` // active, inactive
	LastLoginAt *time.Time `json:"lastLogin,omitempty"`
	CreatedAt   time.Time  `json:"created"`
	UpdatedAt   time.Time  `json:"-"`
}

// TableName 指定表名
func (User) TableName() string {
	return "users"
}

// UserResponse 用户响应结构
type UserResponse struct {
	ID        string `json:"id"`
	Username  string `json:"username"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	Group     string `json:"groupId,omitempty"`
	GroupName string `json:"groupName,omitempty"`
	Status    string `json:"status"`
	Created   string `json:"created,omitempty"`
	LastLogin string `json:"lastLogin,omitempty"`
}

// ToResponse 转换为响应格式
func (u *User) ToResponse() *UserResponse {
	resp := &UserResponse{
		ID:       u.ID.String(),
		Username: u.Username,
		Name:     u.Name,
		Email:    u.Email,
		Role:     u.Role,
		Status:   u.Status,
		Created:  u.CreatedAt.Format("2006-01-02 15:04:05"),
	}

	if u.GroupID != nil {
		resp.Group = u.GroupID.String()
	}

	if u.Group != nil {
		resp.GroupName = u.Group.Name
	}

	if u.LastLoginAt != nil {
		resp.LastLogin = u.LastLoginAt.Format("2006-01-02 15:04:05")
	}

	return resp
}

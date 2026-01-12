package handlers

import (
	"encoding/json"
	"strconv"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/middleware"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// UserHandler 用户处理器
type UserHandler struct{}

func NewUserHandler() *UserHandler {
	return &UserHandler{}
}

// ListUsers 获取用户列表
func (h *UserHandler) ListUsers(c *gin.Context) {
	search := c.Query("search")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))

	offset := (page - 1) * size

	query := database.DB.Model(&models.User{}).Preload("Group")

	if search != "" {
		query = query.Where("username LIKE ? OR name LIKE ? OR email LIKE ?",
			"%"+search+"%", "%"+search+"%", "%"+search+"%")
	}

	var total int64
	query.Count(&total)

	var users []models.User
	query.Offset(offset).Limit(size).Order("created_at DESC").Find(&users)

	items := make([]*models.UserResponse, 0, len(users))
	for i := range users {
		items = append(items, users[i].ToResponse())
	}

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
		"pages": (int(total) + size - 1) / size,
	})
}

// CreateUserRequest 创建用户请求
type CreateUserRequest struct {
	Username string `json:"username" binding:"required"`
	Name     string `json:"name" binding:"required"`
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=6"`
	Role     string `json:"role" binding:"required"`
	GroupID  string `json:"groupId"`
}

// CreateUser 创建用户
func (h *UserHandler) CreateUser(c *gin.Context) {
	var req CreateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	// 密码加密
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		response.InternalServerError(c, "密码加密失败")
		return
	}

	user := &models.User{
		Username: req.Username,
		Name:     req.Name,
		Email:    req.Email,
		Password: string(hashedPassword),
		Role:     req.Role,
		Status:   "active",
	}

	if req.GroupID != "" {
		groupID, err := uuid.Parse(req.GroupID)
		if err == nil {
			user.GroupID = &groupID
		}
	}

	if err := database.DB.Create(user).Error; err != nil {
		response.InternalServerError(c, "创建用户失败")
		return
	}

	// 创建审计日志
	currentUserID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &currentUserID,
		Action:       "create",
		ResourceType: "user",
		ResourceID:   &user.ID,
		ResourceName: user.Username,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	database.DB.Preload("Group").First(user, user.ID)
	response.Created(c, user.ToResponse())
}

// UpdateUserRequest 更新用户请求
type UpdateUserRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email" binding:"omitempty,email"`
	Role     string `json:"role"`
	GroupID  string `json:"groupId"`
	Status   string `json:"status"` // active, inactive
	Password string `json:"password" binding:"omitempty,min=6"`
}

// UpdateUser 更新用户
func (h *UserHandler) UpdateUser(c *gin.Context) {
	id := c.Param("id")
	userID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的用户ID")
		return
	}

	var req UpdateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var user models.User
	if err := database.DB.First(&user, userID).Error; err != nil {
		response.NotFound(c, "用户不存在")
		return
	}

	// 只能修改部分字段
	if req.Name != "" {
		user.Name = req.Name
	}
	if req.Email != "" {
		user.Email = req.Email
	}
	if req.Role != "" {
		user.Role = req.Role
	}
	if req.Status != "" {
		user.Status = req.Status
	}
	if req.GroupID != "" {
		if req.GroupID == "remove" {
			user.GroupID = nil
		} else {
			groupID, err := uuid.Parse(req.GroupID)
			if err == nil {
				user.GroupID = &groupID
			}
		}
	}

	// 如果提供了密码，则更新密码
	if req.Password != "" {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
		if err == nil {
			user.Password = string(hashedPassword)
		}
	}

	if err := database.DB.Save(&user).Error; err != nil {
		response.InternalServerError(c, "更新用户失败")
		return
	}

	// 创建审计日志
	currentUserID, _ := middleware.GetUserID(c)
	details, _ := json.Marshal("Updated user profile")
	auditLog := &models.AuditLog{
		UserID:       &currentUserID,
		Action:       "update",
		ResourceType: "user",
		ResourceID:   &user.ID,
		ResourceName: user.Username,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
		Details:      json.RawMessage(details),
	}
	database.DB.Create(auditLog)

	database.DB.Preload("Group").First(&user, user.ID)
	response.Success(c, user.ToResponse())
}

// DeleteUser 删除用户
func (h *UserHandler) DeleteUser(c *gin.Context) {
	id := c.Param("id")
	userID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的用户ID")
		return
	}

	// 检查是否是系统管理员
	var user models.User
	if err := database.DB.First(&user, userID).Error; err != nil {
		response.NotFound(c, "用户不存在")
		return
	}

	if user.Username == "admin" {
		response.Forbidden(c, "不能删除默认系统管理员")
		return
	}

	if err := database.DB.Delete(&user).Error; err != nil {
		response.InternalServerError(c, "删除用户失败")
		return
	}

	// 创建审计日志
	currentUserID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &currentUserID,
		Action:       "delete",
		ResourceType: "user",
		ResourceID:   &userID,
		ResourceName: user.Username,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, nil)
}

// GroupHandler 组处理器
type GroupHandler struct{}

func NewGroupHandler() *GroupHandler {
	return &GroupHandler{}
}

// ListGroups 获取组列表
func (h *GroupHandler) ListGroups(c *gin.Context) {
	var groups []models.Group
	database.DB.Order("created_at DESC").Find(&groups)

	items := make([]*models.GroupResponse, 0, len(groups))
	for i := range groups {
		// 统计实例数和成员数
		var instanceCount, memberCount int64
		database.DB.Model(&models.Instance{}).Where("group_id = ?", groups[i].ID).Count(&instanceCount)
		database.DB.Model(&models.User{}).Where("group_id = ?", groups[i].ID).Count(&memberCount)

		items = append(items, groups[i].ToResponse(int(instanceCount), int(memberCount), "0GB"))
	}

	response.Success(c, gin.H{
		"items": items,
		"total": len(items),
	})
}

// CreateGroupRequest 创建组请求
type CreateGroupRequest struct {
	Name         string `json:"name" binding:"required"`
	Description  string `json:"description"`
	MaxInstances int    `json:"maxInstances"`
	MaxStorage   int64  `json:"maxStorage"`
}

// CreateGroup 创建组
func (h *GroupHandler) CreateGroup(c *gin.Context) {
	var req CreateGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	group := &models.Group{
		Name:         req.Name,
		Description:  req.Description,
		MaxInstances: req.MaxInstances,
		MaxStorage:   req.MaxStorage,
		Status:       "active",
	}

	if err := database.DB.Create(group).Error; err != nil {
		response.InternalServerError(c, "创建组失败")
		return
	}

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "create",
		ResourceType: "group",
		ResourceID:   &group.ID,
		ResourceName: group.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Created(c, group.ToResponse(0, 0, "0GB"))
}

// UpdateGroupRequest 更新组请求
type UpdateGroupRequest struct {
	Name         string `json:"name"`
	Description  string `json:"description"`
	MaxInstances int    `json:"maxInstances"`
	MaxStorage   int64  `json:"maxStorage"`
	Status       string `json:"status"`
}

// UpdateGroup 更新组
func (h *GroupHandler) UpdateGroup(c *gin.Context) {
	id := c.Param("id")
	groupID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的组ID")
		return
	}

	var req UpdateGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var group models.Group
	if err := database.DB.First(&group, groupID).Error; err != nil {
		response.NotFound(c, "组不存在")
		return
	}

	if req.Name != "" {
		group.Name = req.Name
	}
	if req.Description != "" {
		group.Description = req.Description
	}
	if req.MaxInstances > 0 {
		group.MaxInstances = req.MaxInstances
	}
	if req.MaxStorage > 0 {
		group.MaxStorage = req.MaxStorage
	}
	if req.Status != "" {
		group.Status = req.Status
	}

	if err := database.DB.Save(&group).Error; err != nil {
		response.InternalServerError(c, "更新组失败")
		return
	}

	// 统计数据
	var instanceCount, memberCount int64
	database.DB.Model(&models.Instance{}).Where("group_id = ?", group.ID).Count(&instanceCount)
	database.DB.Model(&models.User{}).Where("group_id = ?", group.ID).Count(&memberCount)

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "update",
		ResourceType: "group",
		ResourceID:   &group.ID,
		ResourceName: group.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, group.ToResponse(int(instanceCount), int(memberCount), "0GB"))
}

// DeleteGroup 删除组
func (h *GroupHandler) DeleteGroup(c *gin.Context) {
	id := c.Param("id")
	groupID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的组ID")
		return
	}

	// 检查组内是否有实例
	var instanceCount int64
	database.DB.Model(&models.Instance{}).Where("group_id = ?", groupID).Count(&instanceCount)
	if instanceCount > 0 {
		response.Forbidden(c, "组内还有实例，无法删除")
		return
	}

	// 检查组内是否有用户
	var userCount int64
	database.DB.Model(&models.User{}).Where("group_id = ?", groupID).Count(&userCount)
	if userCount > 0 {
		response.Forbidden(c, "组内还有用户，无法删除")
		return
	}

	var group models.Group
	if err := database.DB.First(&group, groupID).Error; err != nil {
		response.NotFound(c, "组不存在")
		return
	}

	if err := database.DB.Delete(&group).Error; err != nil {
		response.InternalServerError(c, "删除组失败")
		return
	}

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "delete",
		ResourceType: "group",
		ResourceID:   &group.ID,
		ResourceName: group.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, nil)
}

// GetGroupResources 获取组资源使用情况
func (h *GroupHandler) GetGroupResources(c *gin.Context) {
	id := c.Param("id")
	groupID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的组ID")
		return
	}

	var group models.Group
	if err := database.DB.First(&group, groupID).Error; err != nil {
		response.NotFound(c, "组不存在")
		return
	}

	// 模拟数据
	response.Success(c, gin.H{
		"groupId":           group.ID.String(),
		"groupName":         group.Name,
		"metrics":           []gin.H{},
		"totalStorageUsed":  "0GB",
		"totalInstances":    0,
		"storageUsageRate":  0.0,
		"instanceUsageRate": 0.0,
	})
}

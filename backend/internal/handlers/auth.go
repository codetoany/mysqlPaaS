package handlers

import (
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/middleware"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

// AuthHandler 认证处理器
type AuthHandler struct{}

// NewAuthHandler 创建认证处理器
func NewAuthHandler() *AuthHandler {
	return &AuthHandler{}
}

// LoginRequest 登录请求
type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

// LoginResponse 登录响应
type LoginResponse struct {
	Token string              `json:"token"`
	User  *models.UserResponse `json:"user"`
}

// Login 用户登录
// @Summary 用户登录
// @Tags 认证
// @Accept json
// @Produce json
// @Param request body LoginRequest true "登录请求"
// @Success 200 {object} response.Response{data=LoginResponse}
// @Router /auth/login [post]
func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	// 查询用户
	var user models.User
	if err := database.DB.Where("username = ?", req.Username).First(&user).Error; err != nil {
		response.Unauthorized(c, "用户名或密码错误")
		return
	}

	// 验证密码
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
		response.Unauthorized(c, "用户名或密码错误")
		return
	}

	// 检查用户状态
	if user.Status != "active" {
		response.Forbidden(c, "用户已被禁用")
		return
	}

	// 更新最后登录时间
	now := time.Now()
	user.LastLoginAt = &now
	database.DB.Save(&user)

	// 生成token
	token, err := middleware.GenerateToken(&user)
	if err != nil {
		response.InternalServerError(c, "生成令牌失败")
		return
	}

	// 加载用户组信息
	if user.GroupID != nil {
		database.DB.First(&user.Group, user.GroupID)
	}

	// 创建审计日志
	auditLog := &models.AuditLog{
		UserID:       &user.ID,
		Action:       "login",
		ResourceType: "auth",
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, LoginResponse{
		Token: token,
		User:  user.ToResponse(),
	})
}

// Logout 用户登出
// @Summary 用户登出
// @Tags 认证
// @Produce json
// @Success 200 {object} response.Response
// @Security Bearer
// @Router /auth/logout [post]
func (h *AuthHandler) Logout(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)

	// 创建审计日志
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "logout",
		ResourceType: "auth",
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, nil)
}

// GetMe 获取当前用户信息
// @Summary 获取当前用户信息
// @Tags 认证
// @Produce json
// @Success 200 {object} response.Response{data=models.UserResponse}
// @Security Bearer
// @Router /auth/me [get]
func (h *AuthHandler) GetMe(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)

	var user models.User
	if err := database.DB.Preload("Group").First(&user, userID).Error; err != nil {
		response.NotFound(c, "用户不存在")
		return
	}

	response.Success(c, user.ToResponse())
}

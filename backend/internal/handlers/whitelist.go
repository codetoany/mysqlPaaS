package handlers

import (
	"net"
	"net/http"
	"strings"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// GetInstanceWhitelist 获取实例的IP白名单列表
func GetInstanceWhitelist(c *gin.Context) {
	instanceID := c.Param("id")
	listType := c.DefaultQuery("type", "") // whitelist 或 blacklist，空则返回全部

	var whitelists []models.IPWhitelist
	query := database.DB.Where("instance_id = ?", instanceID).Preload("Creator")
	
	if listType != "" {
		query = query.Where("type = ?", listType)
	}
	
	if err := query.Order("created_at DESC").Find(&whitelists).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "获取白名单失败")
		return
	}

	items := make([]*models.IPWhitelistResponse, len(whitelists))
	for i, w := range whitelists {
		items[i] = w.ToResponse()
	}

	response.Success(c, gin.H{
		"items": items,
		"total": len(items),
	})
}

// AddIPToWhitelist 添加IP到白名单
func AddIPToWhitelist(c *gin.Context) {
	instanceID := c.Param("id")

	var req struct {
		IP          string `json:"ip" binding:"required"`
		Type        string `json:"type"`        // whitelist 或 blacklist，默认 whitelist
		Description string `json:"description"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误")
		return
	}

	// 验证IP格式
	if !isValidIPOrCIDR(req.IP) {
		response.Error(c, http.StatusBadRequest, "IP地址格式无效，支持单个IP或CIDR格式(如192.168.1.0/24)")
		return
	}

	// 验证实例是否存在
	instUUID, err := uuid.Parse(instanceID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, "id = ?", instUUID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "实例不存在")
		return
	}

	// 设置默认类型
	if req.Type == "" {
		req.Type = "whitelist"
	}
	if req.Type != "whitelist" && req.Type != "blacklist" {
		response.Error(c, http.StatusBadRequest, "类型只能是 whitelist 或 blacklist")
		return
	}

	// 检查是否已存在
	var existing models.IPWhitelist
	if err := database.DB.Where("instance_id = ? AND ip = ? AND type = ?", instUUID, req.IP, req.Type).First(&existing).Error; err == nil {
		response.Error(c, http.StatusConflict, "该IP已存在于列表中")
		return
	}

	// 获取当前用户ID
	var creatorID *uuid.UUID
	if userID, exists := c.Get("userID"); exists {
		if uid, ok := userID.(uuid.UUID); ok {
			creatorID = &uid
		}
	}

	whitelist := models.IPWhitelist{
		InstanceID:  instUUID,
		IP:          req.IP,
		Type:        req.Type,
		Description: req.Description,
		CreatorID:   creatorID,
	}

	if err := database.DB.Create(&whitelist).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "添加失败")
		return
	}

	// 重新加载以获取Creator信息
	database.DB.Preload("Creator").First(&whitelist, "id = ?", whitelist.ID)

	response.Success(c, whitelist.ToResponse())
}

// UpdateWhitelistItem 更新白名单项
func UpdateWhitelistItem(c *gin.Context) {
	itemID := c.Param("itemId")

	var req struct {
		IP          string `json:"ip"`
		Description string `json:"description"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误")
		return
	}

	itemUUID, err := uuid.Parse(itemID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的ID")
		return
	}

	var whitelist models.IPWhitelist
	if err := database.DB.First(&whitelist, "id = ?", itemUUID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "记录不存在")
		return
	}

	// 如果更新IP，验证格式
	if req.IP != "" && req.IP != whitelist.IP {
		if !isValidIPOrCIDR(req.IP) {
			response.Error(c, http.StatusBadRequest, "IP地址格式无效")
			return
		}
		whitelist.IP = req.IP
	}

	if req.Description != "" {
		whitelist.Description = req.Description
	}

	if err := database.DB.Save(&whitelist).Error; err != nil {
		response.Error(c, http.StatusInternalServerError, "更新失败")
		return
	}

	database.DB.Preload("Creator").First(&whitelist, "id = ?", whitelist.ID)
	response.Success(c, whitelist.ToResponse())
}

// DeleteWhitelistItem 删除白名单项
func DeleteWhitelistItem(c *gin.Context) {
	itemID := c.Param("itemId")

	itemUUID, err := uuid.Parse(itemID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的ID")
		return
	}

	result := database.DB.Delete(&models.IPWhitelist{}, "id = ?", itemUUID)
	if result.Error != nil {
		response.Error(c, http.StatusInternalServerError, "删除失败")
		return
	}

	if result.RowsAffected == 0 {
		response.Error(c, http.StatusNotFound, "记录不存在")
		return
	}

	response.Success(c, gin.H{"message": "删除成功"})
}

// BatchAddToWhitelist 批量添加IP到白名单
func BatchAddToWhitelist(c *gin.Context) {
	instanceID := c.Param("id")

	var req struct {
		IPs         []string `json:"ips" binding:"required"`
		Type        string   `json:"type"`
		Description string   `json:"description"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, "请求参数错误")
		return
	}

	instUUID, err := uuid.Parse(instanceID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的实例ID")
		return
	}

	if req.Type == "" {
		req.Type = "whitelist"
	}

	// 获取当前用户ID
	var creatorID *uuid.UUID
	if userID, exists := c.Get("userID"); exists {
		if uid, ok := userID.(uuid.UUID); ok {
			creatorID = &uid
		}
	}

	var added, skipped int
	var invalidIPs []string

	for _, ip := range req.IPs {
		ip = strings.TrimSpace(ip)
		if ip == "" {
			continue
		}

		if !isValidIPOrCIDR(ip) {
			invalidIPs = append(invalidIPs, ip)
			continue
		}

		// 检查是否已存在
		var existing models.IPWhitelist
		if err := database.DB.Where("instance_id = ? AND ip = ? AND type = ?", instUUID, ip, req.Type).First(&existing).Error; err == nil {
			skipped++
			continue
		}

		whitelist := models.IPWhitelist{
			InstanceID:  instUUID,
			IP:          ip,
			Type:        req.Type,
			Description: req.Description,
			CreatorID:   creatorID,
		}

		if err := database.DB.Create(&whitelist).Error; err == nil {
			added++
		}
	}

	response.Success(c, gin.H{
		"added":      added,
		"skipped":    skipped,
		"invalidIPs": invalidIPs,
	})
}

// isValidIPOrCIDR 验证IP地址或CIDR格式
func isValidIPOrCIDR(ip string) bool {
	// 尝试解析为单个IP
	if net.ParseIP(ip) != nil {
		return true
	}

	// 尝试解析为CIDR
	_, _, err := net.ParseCIDR(ip)
	return err == nil
}

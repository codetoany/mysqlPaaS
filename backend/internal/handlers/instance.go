package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/middleware"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/scheduler"
	"github.com/dbaas/mysql-platform/pkg/docker"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// InstanceHandler 实例处理器
type InstanceHandler struct{}

// NewInstanceHandler 创建实例处理器
func NewInstanceHandler() *InstanceHandler {
	return &InstanceHandler{}
}

// ListInstances 获取实例列表
func (h *InstanceHandler) ListInstances(c *gin.Context) {
	search := c.Query("search")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))
	status := c.Query("status")

	offset := (page - 1) * size

	query := database.DB.Model(&models.Instance{}).Preload("Creator")

	if search != "" {
		query = query.Where("name LIKE ?", "%"+search+"%")
	}

	if status != "" {
		query = query.Where("status = ?", status)
	}

	var total int64
	query.Count(&total)

	var instances []models.Instance
	query.Offset(offset).Limit(size).Order("created_at DESC").Find(&instances)

	items := make([]*models.InstanceResponse, 0, len(instances))
	for i := range instances {
		items = append(items, instances[i].ToResponse())
	}

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
		"pages": (int(total) + size - 1) / size,
	})
}

// GetInstance 获取实例详情
func (h *InstanceHandler) GetInstance(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	response.Success(c, instance.ToDetailResponse())
}

// CreateInstanceRequest 创建实例请求
type CreateInstanceRequest struct {
	Name         string `json:"name" binding:"required"`
	Type         string `json:"type" binding:"required"`
	Version      string `json:"version" binding:"required"`
	Storage      int64  `json:"storage" binding:"required"`
	CPU          int    `json:"cpu"`
	Memory       int    `json:"memory"`
	RootPassword string `json:"rootPassword"`
	Charset      string `json:"charset"`
	Collation    string `json:"collation"`
	// 主备模式下的备库配置（可选，不填则使用主库配置）
	SlaveCPU     int   `json:"slaveCpu"`
	SlaveMemory  int   `json:"slaveMemory"`
	SlaveStorage int64 `json:"slaveStorage"`
}

// CreateInstance 创建实例
func (h *InstanceHandler) CreateInstance(c *gin.Context) {
	var req CreateInstanceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	userID, _ := middleware.GetUserID(c)

	// 判断是否为主备模式
	isMasterSlave := req.Type == "主备" || req.Type == "master-slave"

	// 创建主实例
	instance := &models.Instance{
		Name:         req.Name,
		Type:         req.Type,
		Version:      req.Version,
		Storage:      req.Storage,
		Status:       "creating",
		Host:         "localhost",
		Port:         3306,
		DatabaseName: "mysql",
		Username:     "root",
		Password:     req.RootPassword,
		CreatorID:    &userID,
		Config: models.InstanceConfig{
			CPU:             req.CPU,
			Memory:          req.Memory,
			Storage:         formatStorage(req.Storage),
			DatabaseVersion: req.Version,
			Mode:            req.Type,
			Role:            func() string { if isMasterSlave { return "master" } else { return "" } }(),
			Charset:         req.Charset,
			Collation:       req.Collation,
		},
	}

	if instance.Password == "" {
		instance.Password = generatePassword()
	}
	if instance.Config.Charset == "" {
		instance.Config.Charset = "utf8mb4"
	}
	if instance.Config.Collation == "" {
		instance.Config.Collation = "utf8mb4_general_ci"
	}

	if err := database.DB.Create(instance).Error; err != nil {
		response.InternalServerError(c, "创建实例失败")
		return
	}

	// 实际创建Docker容器
	containerName := fmt.Sprintf("dbaas-mysql-%s", instance.ID.String()[:8])
	// 分配一个随机宿主机端口 (临时逻辑，实际应从资源池分配)
	hostPort := strconv.Itoa(33060 + int(instance.ID[0]))

	// 使用独立的 context，避免 HTTP 请求超时导致容器创建被取消
	// 设置 10 分钟超时，足够拉取镜像和创建容器
	dockerCtx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	containerID, port, err := docker.CreateAndStartContainer(dockerCtx, &docker.ContainerConfig{
		Name:   containerName,
		Image:  "mysql:8.0",
		CPU:    int64(req.CPU),
		Memory: int64(req.Memory) * 1024 * 1024 * 1024, // GB转字节
		Env: []string{
			"MYSQL_ROOT_PASSWORD=" + instance.Password,
			"MYSQL_DATABASE=" + instance.DatabaseName,
			"MYSQL_COLLATION=" + instance.Config.Collation,
		},
		Ports: map[string]string{
			"3306": hostPort,
		},
		Network: "dbaas-network",
	})

	if err != nil {
		fmt.Printf("Docker creation failed: %v\n", err)
		instance.Status = "error"
		database.DB.Save(instance)
		response.InternalServerError(c, "底层资源创建失败")
		return
	}

	instance.Status = "running"
	instance.ContainerID = containerID
	// 使用实际返回的端口，虽然理论上应与hostPort一致
	if port > 0 {
		instance.Port = port
	} else {
		instance.Port, _ = strconv.Atoi(hostPort)
	}
	instance.Host = getExternalIP()
	database.DB.Save(instance)

	// 异步配置root远程连接权限
	go func(containerID, password string) {
		// 等待MySQL启动（最多等待60秒）
		for i := 0; i < 30; i++ {
			time.Sleep(2 * time.Second)
			// 尝试执行SQL检查MySQL是否就绪
			cmd := []string{
				"mysql", "-uroot", "-p" + password, "-e", "SELECT 1",
			}
			_, err := docker.ExecInContainer(context.Background(), containerID, cmd)
			if err == nil {
				break
			}
		}

		// 配置root远程连接权限
		grantCmd := []string{
			"mysql", "-uroot", "-p" + password, "-e",
			fmt.Sprintf("CREATE USER IF NOT EXISTS 'root'@'%%' IDENTIFIED BY '%s'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;", password),
		}
		_, err := docker.ExecInContainer(context.Background(), containerID, grantCmd)
		if err != nil {
			fmt.Printf("Warning: Failed to grant remote access for root: %v\n", err)
		} else {
			fmt.Printf("Successfully granted remote access for root on container %s\n", containerID[:12])
		}
	}(containerID, instance.Password)

	// 创建审计日志
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "create",
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	// 如果是主备模式，异步创建备库并配置主从复制
	if isMasterSlave {
		go h.createSlaveInstance(instance, &req, userID)
	}

	// 重新加载以获取创建者信息
	database.DB.Preload("Creator").First(instance, instance.ID)

	response.Created(c, instance.ToResponse())
}

// createSlaveInstance 异步创建备库实例
func (h *InstanceHandler) createSlaveInstance(master *models.Instance, req *CreateInstanceRequest, userID uuid.UUID) {
	// 等待主库完全就绪
	time.Sleep(30 * time.Second)

	// 确定备库配置，如果未指定则使用主库配置
	slaveCPU := req.SlaveCPU
	if slaveCPU <= 0 {
		slaveCPU = req.CPU
	}
	slaveMemory := req.SlaveMemory
	if slaveMemory <= 0 {
		slaveMemory = req.Memory
	}
	slaveStorage := req.SlaveStorage
	if slaveStorage <= 0 {
		slaveStorage = req.Storage
	}

	// 创建备库实例记录
	slaveName := master.Name + "-slave"
	slave := &models.Instance{
		Name:         slaveName,
		Type:         master.Type,
		Version:      master.Version,
		Storage:      slaveStorage,
		Status:       "creating",
		Host:         "localhost",
		Port:         3306,
		DatabaseName: master.DatabaseName,
		Username:     master.Username,
		Password:     master.Password,
		MasterID:     &master.ID,
		CreatorID:    &userID,
		Config: models.InstanceConfig{
			CPU:             slaveCPU,
			Memory:          slaveMemory,
			Storage:         formatStorage(slaveStorage),
			DatabaseVersion: master.Version,
			Mode:            master.Type,
			Role:            "slave",
			Charset:         master.Config.Charset,
			Collation:       master.Config.Collation,
		},
	}

	if err := database.DB.Create(slave).Error; err != nil {
		fmt.Printf("Failed to create slave instance record: %v\n", err)
		return
	}

	// 创建备库Docker容器
	containerName := fmt.Sprintf("dbaas-mysql-%s", slave.ID.String()[:8])
	hostPort := strconv.Itoa(33060 + int(slave.ID[0]))

	dockerCtx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	containerID, port, err := docker.CreateAndStartContainer(dockerCtx, &docker.ContainerConfig{
		Name:   containerName,
		Image:  fmt.Sprintf("mysql:%s", master.Version),
		CPU:    int64(slaveCPU),
		Memory: int64(slaveMemory) * 1024 * 1024 * 1024,
		Env: []string{
			"MYSQL_ROOT_PASSWORD=" + slave.Password,
			"MYSQL_DATABASE=" + slave.DatabaseName,
			"MYSQL_COLLATION=" + slave.Config.Collation,
		},
		Ports: map[string]string{
			"3306": hostPort,
		},
		Network: "dbaas-network",
	})

	if err != nil {
		fmt.Printf("Failed to create slave container: %v\n", err)
		slave.Status = "error"
		database.DB.Save(slave)
		return
	}

	slave.ContainerID = containerID
	if port > 0 {
		slave.Port = port
	} else {
		slave.Port, _ = strconv.Atoi(hostPort)
	}
	slave.Host = getExternalIP()
	slave.Status = "creating"
	database.DB.Save(slave)

	// 等待备库MySQL启动
	for i := 0; i < 60; i++ {
		time.Sleep(2 * time.Second)
		cmd := []string{"mysqladmin", "-uroot", fmt.Sprintf("-p%s", slave.Password), "ping"}
		_, err := docker.ExecInContainer(context.Background(), containerID, cmd)
		if err == nil {
			fmt.Printf("Slave MySQL container ready after %d seconds\n", (i+1)*2)
			// 额外等待10秒确保MySQL完全初始化
			time.Sleep(10 * time.Second)
			
			// 验证可以执行SQL命令
			verifyCmd := []string{"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e 'SELECT 1;'", slave.Password)}
			_, verifyErr := docker.ExecInContainer(context.Background(), containerID, verifyCmd)
			if verifyErr == nil {
				fmt.Printf("Slave MySQL fully initialized\n")
				break
			}
			fmt.Printf("MySQL not fully ready yet, continuing to wait...\n")
		}
		if i == 59 {
			fmt.Printf("Slave MySQL startup timeout\n")
			slave.Status = "error"
			database.DB.Save(slave)
			return
		}
	}

	// 配置主从复制
	if err := h.setupReplication(master, slave); err != nil {
		fmt.Printf("Failed to setup replication: %v\n", err)
		slave.Status = "error"
		config := slave.Config
		config.ReplicationStatus = "error"
		slave.Config = config
		database.DB.Save(slave)
		return
	}

	// 更新从库状态和复制状态
	slave.Status = "running"
	slaveConfig := slave.Config
	slaveConfig.ReplicationStatus = "normal"
	slave.Config = slaveConfig
	database.DB.Save(slave)

	// 更新主库的复制状态
	masterConfig := master.Config
	masterConfig.ReplicationStatus = "normal"
	master.Config = masterConfig
	database.DB.Save(master)

	fmt.Printf("Successfully created slave instance %s for master %s\n", slave.Name, master.Name)
}

// setupReplication 配置主从复制
func (h *InstanceHandler) setupReplication(master, slave *models.Instance) error {
	ctx := context.Background()
	pass := master.Password

	// 等待一段时间确保两个MySQL都完全就绪
	time.Sleep(5 * time.Second)

	// 1. 在主库上配置 server-id 和创建复制用户
	fmt.Printf("Setting up replication: configuring master server-id...\n")
	masterServerIDCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SET GLOBAL server_id = 1;\"", pass),
	}
	if _, err := docker.ExecInContainer(ctx, master.ContainerID, masterServerIDCmd); err != nil {
		fmt.Printf("Warning: Failed to set master server_id: %v\n", err)
	}

	// 创建复制用户
	fmt.Printf("Setting up replication: creating replication user...\n")
	replUser := "repl_user"
	replPass := fmt.Sprintf("repl_%d", time.Now().UnixNano())
	createUserSQL := fmt.Sprintf(
		"DROP USER IF EXISTS '%s'@'%%'; "+
			"CREATE USER '%s'@'%%' IDENTIFIED WITH mysql_native_password BY '%s'; "+
			"GRANT REPLICATION SLAVE ON *.* TO '%s'@'%%'; "+
			"FLUSH PRIVILEGES;",
		replUser, replUser, replPass, replUser,
	)
	createUserCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"%s\"", pass, createUserSQL),
	}
	if _, err := docker.ExecInContainer(ctx, master.ContainerID, createUserCmd); err != nil {
		return fmt.Errorf("创建复制用户失败: %w", err)
	}
	fmt.Printf("Setting up replication: replication user created successfully\n")

	// 2. 在备库上配置 server-id
	fmt.Printf("Setting up replication: configuring slave server-id...\n")
	slaveServerIDCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SET GLOBAL server_id = 2;\"", pass),
	}
	if _, err := docker.ExecInContainer(ctx, slave.ContainerID, slaveServerIDCmd); err != nil {
		return fmt.Errorf("配置从库server_id失败: %w", err)
	}

	// 3. 获取主库的 binlog 位置
	fmt.Printf("Setting up replication: getting master binlog position...\n")
	binlogCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -N -e \"SHOW MASTER STATUS;\"", pass),
	}
	binlogOutput, err := docker.ExecInContainer(ctx, master.ContainerID, binlogCmd)
	if err != nil {
		return fmt.Errorf("获取主库binlog位置失败: %w", err)
	}

	// 解析 binlog 文件名和位置
	binlogFile, binlogPos := parseBinlogPosition(string(binlogOutput))
	fmt.Printf("Setting up replication: binlog file=%s, position=%s\n", binlogFile, binlogPos)

	// 4. 获取主库容器在 Docker 网络中的 IP
	masterIP, err := docker.GetContainerNetworkIP(ctx, master.ContainerID, "dbaas-network")
	if err != nil {
		masterIP = master.ContainerID[:12]
		fmt.Printf("Failed to get master IP, using container ID: %s\n", masterIP)
	}
	fmt.Printf("Setting up replication: master IP=%s\n", masterIP)

	// 5. 配置备库连接主库
	fmt.Printf("Setting up replication: configuring slave to connect to master...\n")
	changeMasterSQL := fmt.Sprintf(
		"STOP SLAVE; "+
			"CHANGE MASTER TO MASTER_HOST='%s', MASTER_PORT=3306, "+
			"MASTER_USER='%s', MASTER_PASSWORD='%s', "+
			"MASTER_LOG_FILE='%s', MASTER_LOG_POS=%s; "+
			"START SLAVE;",
		masterIP, replUser, replPass, binlogFile, binlogPos,
	)
	changeMasterCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"%s\"", pass, changeMasterSQL),
	}
	if _, err := docker.ExecInContainer(ctx, slave.ContainerID, changeMasterCmd); err != nil {
		return fmt.Errorf("配置从库复制失败: %w", err)
	}
	fmt.Printf("Setting up replication: slave configured successfully\n")

	// 6. 创建复制关系记录
	relation := &models.ReplicationRelation{
		MasterID:        master.ID,
		SlaveID:         slave.ID,
		Status:          models.ReplicationActive,
		ReplicationUser: replUser,
	}
	database.DB.Create(relation)

	return nil
}

// parseBinlogPosition 解析 binlog 位置
func parseBinlogPosition(output string) (string, string) {
	lines := strings.Split(output, "\n")
	for _, line := range lines {
		fields := strings.Fields(line)
		if len(fields) >= 2 {
			return fields[0], fields[1]
		}
	}
	return "mysql-bin.000001", "4"
}

// UpdateInstanceRequest 更新实例请求
type UpdateInstanceRequest struct {
	Name           string `json:"name"`
	MaxConnections int    `json:"maxConnections"`
}

// UpdateInstance 更新实例
func (h *InstanceHandler) UpdateInstance(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req UpdateInstanceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 更新实例
	if req.Name != "" {
		instance.Name = req.Name
	}
	if req.MaxConnections > 0 {
		config := instance.Config
		config.MaxConnections = req.MaxConnections
		instance.Config = config
	}

	database.DB.Save(&instance)

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "update",
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	database.DB.Preload("Creator").First(&instance, instance.ID)
	response.Success(c, instance.ToResponse())
}

// DeleteInstance 删除实例
func (h *InstanceHandler) DeleteInstance(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 收集需要删除的实例列表（包括主备关系中的关联实例）
	instancesToDelete := []models.Instance{instance}

	// 检查是否为主库，如果是则需要同时删除所有从库
	if instance.Type == "主备" || instance.Type == "master-slave" {
		if instance.MasterID == nil {
			// 这是主库，查找所有从库
			var slaves []models.Instance
			database.DB.Where("master_id = ?", instance.ID).Find(&slaves)
			instancesToDelete = append(instancesToDelete, slaves...)
		} else {
			// 这是从库，查找主库
			var master models.Instance
			if err := database.DB.First(&master, instance.MasterID).Error; err == nil {
				// 查找主库的所有从库（包括当前实例）
				var allSlaves []models.Instance
				database.DB.Where("master_id = ?", master.ID).Find(&allSlaves)
				
				// 将主库和所有从库都加入删除列表
				instancesToDelete = []models.Instance{master}
				instancesToDelete = append(instancesToDelete, allSlaves...)
			}
		}
	}

	// 并行删除所有相关实例的容器，加快删除速度
	var wg sync.WaitGroup
	for i := range instancesToDelete {
		wg.Add(1)
		go func(inst *models.Instance) {
			defer wg.Done()
			h.deleteInstanceInternal(inst)
		}(&instancesToDelete[i])
	}
	wg.Wait()

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       "delete",
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, nil)
}

// deleteInstanceInternal 内部删除实例方法
func (h *InstanceHandler) deleteInstanceInternal(instance *models.Instance) {
	// 1. 删除关联的备份策略 (从数据库和调度器)
	var policies []models.BackupPolicy
	database.DB.Where("instance_id = ?", instance.ID).Find(&policies)
	for _, p := range policies {
		// 从调度器移除
		scheduler.GlobalScheduler.RemovePolicy(p.ID.String())
	}
	if err := database.DB.Where("instance_id = ?", instance.ID).Delete(&models.BackupPolicy{}).Error; err != nil {
		fmt.Printf("Warning: failed to delete backup policies: %v\n", err)
	}

	// 2. 删除关联的 SQL 执行历史
	if err := database.DB.Where("instance_id = ?", instance.ID).Delete(&models.SQLHistory{}).Error; err != nil {
		fmt.Printf("Warning: failed to delete SQL history: %v\n", err)
	}

	// 3. 删除复制关系记录
	if err := database.DB.Where("master_id = ? OR slave_id = ?", instance.ID, instance.ID).Delete(&models.ReplicationRelation{}).Error; err != nil {
		fmt.Printf("Warning: failed to delete replication relations: %v\n", err)
	}

	// 4. 删除复制状态记录
	if err := database.DB.Where("slave_id = ?", instance.ID).Delete(&models.ReplicationStatus{}).Error; err != nil {
		fmt.Printf("Warning: failed to delete replication status: %v\n", err)
	}

	// 5. 删除Docker容器 - 使用独立的context，避免HTTP请求超时导致容器删除失败
	if instance.ContainerID != "" {
		// 使用独立的context，设置30秒超时
		dockerCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := docker.StopAndRemoveContainer(dockerCtx, instance.ContainerID); err != nil {
			fmt.Printf("Warning: failed to delete container %s: %v\n", instance.ContainerID, err)
			// 继续执行，即使容器删除失败（可能容器已经不存在）
		}
	}

	// 6. 从数据库软删除实例
	if err := database.DB.Delete(instance).Error; err != nil {
		fmt.Printf("Warning: failed to delete instance from database: %v\n", err)
	}

	fmt.Printf("Deleted instance: %s (ID: %s)\n", instance.Name, instance.ID)
}

// ActionRequest 实例操作请求
type ActionRequest struct {
	Action string `json:"action" binding:"required"` // start, stop, restart
}

// InstanceAction 实例操作（启动/停止/重启）
func (h *InstanceHandler) InstanceAction(c *gin.Context) {
	id := c.Param("id")

	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req ActionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 实际执行Docker容器操作
	var actionErr error
	switch req.Action {
	case "start":
		actionErr = docker.StartContainer(c.Request.Context(), instance.ContainerID)
		if actionErr == nil {
			instance.Status = "running"
		}
	case "stop":
		actionErr = docker.StopContainer(c.Request.Context(), instance.ContainerID)
		if actionErr == nil {
			instance.Status = "stopped"
		}
	case "restart":
		actionErr = docker.RestartContainer(c.Request.Context(), instance.ContainerID)
		if actionErr == nil {
			instance.Status = "running"
		}
	default:
		response.BadRequest(c, "无效的操作类型")
		return
	}

	if actionErr != nil {
		// 如果是容器不存在的错误，特殊处理
		if docker.IsErrNotFound(actionErr) {
			fmt.Printf("Warning: container %s not found for action %s\n", instance.ContainerID, req.Action)
			// 如果是停止操作且容器不存在，认为已经停止
			if req.Action == "stop" {
				instance.Status = "stopped"
				database.DB.Save(&instance)
				response.Success(c, gin.H{"id": instance.ID.String(), "status": instance.Status})
				return
			}
		}
		response.InternalServerError(c, fmt.Sprintf("执行操作 %s 失败: %v", req.Action, actionErr))
		return
	}

	database.DB.Save(&instance)

	// 创建审计日志
	userID, _ := middleware.GetUserID(c)
	auditLog := &models.AuditLog{
		UserID:       &userID,
		Action:       req.Action,
		ResourceType: "instance",
		ResourceID:   &instance.ID,
		ResourceName: instance.Name,
		IPAddress:    c.ClientIP(),
		UserAgent:    c.Request.UserAgent(),
	}
	database.DB.Create(auditLog)

	response.Success(c, gin.H{
		"id":     instance.ID.String(),
		"status": instance.Status,
	})
}

// 辅助函数
func generatePassword() string {
	return "mysql@" + uuid.New().String()[:8]
}

func formatStorage(bytes int64) string {
	gb := bytes / (1024 * 1024 * 1024)
	return fmt.Sprintf("%dGB", gb)
}

func getExternalIP() string {
	// 优先从环境变量获取宿主机IP（可通过docker-compose设置）
	if hostIP := os.Getenv("HOST_IP"); hostIP != "" && hostIP != "127.0.0.1" {
		return hostIP
	}

	// 尝试从宿主机 /proc 获取默认网关对应的接口IP
	if ip := getHostIPFromRoute(); ip != "" {
		return ip
	}

	// 获取网络接口中的非回环IP（优先返回内网IP，适合内部部署）
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return "127.0.0.1"
	}

	// 收集所有非回环IPv4地址
	var privateIPs []string
	var publicIPs []string
	for _, address := range addrs {
		if ipnet, ok := address.(*net.IPNet); ok && !ipnet.IP.IsLoopback() {
			if ipnet.IP.To4() != nil {
				ip := ipnet.IP.String()
				// 跳过Docker内部网段 (172.17-31.x.x)
				if strings.HasPrefix(ip, "172.") {
					parts := strings.Split(ip, ".")
					if len(parts) >= 2 {
						second, _ := strconv.Atoi(parts[1])
						if second >= 17 && second <= 31 {
							continue // Docker默认网段，跳过
						}
					}
				}
				if isPrivateIP(ip) {
					privateIPs = append(privateIPs, ip)
				} else {
					publicIPs = append(publicIPs, ip)
				}
			}
		}
	}

	// 内部部署优先返回内网IP
	if len(privateIPs) > 0 {
		return privateIPs[0]
	}

	// 如果没有内网IP，返回公网IP
	if len(publicIPs) > 0 {
		return publicIPs[0]
	}

	return "127.0.0.1"
}

// getHostIPFromRoute 从宿主机的 /proc/net/route 获取默认网关对应的IP
func getHostIPFromRoute() string {
	// 读取宿主机的路由表
	data, err := os.ReadFile("/host/proc/net/route")
	if err != nil {
		return ""
	}

	// 解析路由表找到默认网关对应的接口
	lines := strings.Split(string(data), "\n")
	var defaultIface string
	for _, line := range lines[1:] { // 跳过标题行
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[1] == "00000000" { // 默认路由
			defaultIface = fields[0]
			break
		}
	}

	if defaultIface == "" {
		return ""
	}

	// 获取该接口的IP地址
	ifaces, err := net.Interfaces()
	if err != nil {
		return ""
	}

	for _, iface := range ifaces {
		if iface.Name == defaultIface {
			addrs, err := iface.Addrs()
			if err != nil {
				continue
			}
			for _, addr := range addrs {
				if ipnet, ok := addr.(*net.IPNet); ok && ipnet.IP.To4() != nil {
					return ipnet.IP.String()
				}
			}
		}
	}

	return ""
}

// isPrivateIP 检查IP是否为私有IP
func isPrivateIP(ip string) bool {
	parsedIP := net.ParseIP(ip)
	if parsedIP == nil {
		return false
	}

	privateBlocks := []string{
		"10.0.0.0/8",
		"172.16.0.0/12",
		"192.168.0.0/16",
	}

	for _, block := range privateBlocks {
		_, cidr, _ := net.ParseCIDR(block)
		if cidr.Contains(parsedIP) {
			return true
		}
	}

	return false
}

// ConfigurationItem 配置项结构
type ConfigurationItem struct {
	Name        string `json:"name"`
	Current     string `json:"current"`
	Default     string `json:"default"`
	Description string `json:"description"`
	Mode        string `json:"mode"`     // restart (重启生效) or dynamic (动态生效)
	Category    string `json:"category"` // 分类：connection, innodb, query, buffer, log, replication, other
}

// ListConfigurations 获取实例配置参数
func (h *InstanceHandler) ListConfigurations(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	// 获取搜索和分类过滤参数
	search := c.DefaultQuery("search", "")
	category := c.DefaultQuery("category", "")

	// 定义所有支持的配置参数
	configs := []ConfigurationItem{
		// ========== 连接相关 ==========
		{Name: "max_connections", Current: getIntConfig(instance.Config.MaxConnections, 151), Default: "151", Description: "允许的最大并发客户端连接数", Mode: "restart", Category: "connection"},
		{Name: "max_user_connections", Current: getIntConfig(instance.Config.MaxUserConnections, 0), Default: "0", Description: "单个用户的最大连接数，0表示不限制", Mode: "dynamic", Category: "connection"},
		{Name: "wait_timeout", Current: getIntConfig(instance.Config.WaitTimeout, 28800), Default: "28800", Description: "非交互式连接的超时时间（秒）", Mode: "dynamic", Category: "connection"},
		{Name: "interactive_timeout", Current: getIntConfig(instance.Config.InteractiveTimeout, 28800), Default: "28800", Description: "交互式连接的超时时间（秒）", Mode: "dynamic", Category: "connection"},
		{Name: "connect_timeout", Current: getIntConfig(instance.Config.ConnectTimeout, 10), Default: "10", Description: "连接超时时间（秒）", Mode: "dynamic", Category: "connection"},

		// ========== InnoDB存储引擎 ==========
		{Name: "innodb_buffer_pool_size", Current: getStrConfig(instance.Config.InnodbBufferPoolSize, "128M"), Default: "128M", Description: "InnoDB缓冲池大小，建议设置为物理内存的50%-80%", Mode: "restart", Category: "innodb"},
		{Name: "innodb_log_buffer_size", Current: getStrConfig(instance.Config.InnodbLogBufferSize, "16M"), Default: "16M", Description: "InnoDB日志缓冲区大小", Mode: "restart", Category: "innodb"},
		{Name: "innodb_log_file_size", Current: getStrConfig(instance.Config.InnodbLogFileSize, "48M"), Default: "48M", Description: "InnoDB重做日志文件大小", Mode: "restart", Category: "innodb"},
		{Name: "innodb_flush_log_at_trx_commit", Current: getIntConfig(instance.Config.InnodbFlushLogAtTrxCommit, 1), Default: "1", Description: "事务提交时日志刷新策略：0=每秒刷新，1=每次提交刷新，2=每次提交写入但每秒刷新", Mode: "dynamic", Category: "innodb"},
		{Name: "innodb_io_capacity", Current: getIntConfig(instance.Config.InnodbIOCapacity, 200), Default: "200", Description: "InnoDB后台任务的I/O容量(IOPS)", Mode: "dynamic", Category: "innodb"},
		{Name: "innodb_io_capacity_max", Current: getIntConfig(instance.Config.InnodbIOCapacityMax, 2000), Default: "2000", Description: "InnoDB后台任务的最大I/O容量", Mode: "dynamic", Category: "innodb"},
		{Name: "innodb_read_io_threads", Current: getIntConfig(instance.Config.InnodbReadIOThreads, 4), Default: "4", Description: "InnoDB读I/O线程数", Mode: "restart", Category: "innodb"},
		{Name: "innodb_write_io_threads", Current: getIntConfig(instance.Config.InnodbWriteIOThreads, 4), Default: "4", Description: "InnoDB写I/O线程数", Mode: "restart", Category: "innodb"},
		{Name: "innodb_lock_wait_timeout", Current: getIntConfig(instance.Config.InnodbLockWaitTimeout, 50), Default: "50", Description: "InnoDB行锁等待超时时间（秒）", Mode: "dynamic", Category: "innodb"},
		{Name: "innodb_print_all_deadlocks", Current: getStrConfig(instance.Config.InnodbPrintAllDeadlocks, "OFF"), Default: "OFF", Description: "是否将所有死锁信息记录到错误日志", Mode: "dynamic", Category: "innodb"},

		// ========== 缓冲区设置 ==========
		{Name: "sort_buffer_size", Current: getStrConfig(instance.Config.SortBufferSize, "256K"), Default: "256K", Description: "排序操作的缓冲区大小（每连接）", Mode: "dynamic", Category: "buffer"},
		{Name: "join_buffer_size", Current: getStrConfig(instance.Config.JoinBufferSize, "256K"), Default: "256K", Description: "JOIN操作的缓冲区大小（每连接）", Mode: "dynamic", Category: "buffer"},
		{Name: "read_buffer_size", Current: getStrConfig(instance.Config.ReadBufferSize, "128K"), Default: "128K", Description: "顺序读取的缓冲区大小（每连接）", Mode: "dynamic", Category: "buffer"},
		{Name: "read_rnd_buffer_size", Current: getStrConfig(instance.Config.ReadRndBufferSize, "256K"), Default: "256K", Description: "随机读取的缓冲区大小（每连接）", Mode: "dynamic", Category: "buffer"},
		{Name: "tmp_table_size", Current: getStrConfig(instance.Config.TmpTableSize, "16M"), Default: "16M", Description: "内存临时表的最大大小", Mode: "dynamic", Category: "buffer"},
		{Name: "max_heap_table_size", Current: getStrConfig(instance.Config.MaxHeapTableSize, "16M"), Default: "16M", Description: "MEMORY引擎表的最大大小", Mode: "dynamic", Category: "buffer"},

		// ========== 查询和执行 ==========
		{Name: "max_allowed_packet", Current: getStrConfig(instance.Config.MaxAllowedPacket, "64M"), Default: "64M", Description: "最大允许的数据包大小", Mode: "dynamic", Category: "query"},
		{Name: "max_execution_time", Current: getIntConfig(instance.Config.MaxExecutionTime, 0), Default: "0", Description: "SELECT语句的执行超时时间（毫秒），0表示不限制", Mode: "dynamic", Category: "query"},
		{Name: "group_concat_max_len", Current: getIntConfig(instance.Config.GroupConcatMaxLen, 1024), Default: "1024", Description: "GROUP_CONCAT函数结果的最大长度", Mode: "dynamic", Category: "query"},
		{Name: "sql_mode", Current: getStrConfig(instance.Config.SqlMode, "ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION"), Default: "ONLY_FULL_GROUP_BY,...", Description: "SQL模式，控制SQL语法和数据验证", Mode: "dynamic", Category: "query"},

		// ========== 日志相关 ==========
		{Name: "slow_query_log", Current: getStrConfig(instance.Config.SlowQueryLog, "OFF"), Default: "OFF", Description: "是否开启慢查询日志", Mode: "dynamic", Category: "log"},
		{Name: "long_query_time", Current: getStrConfig(instance.Config.LongQueryTime, "10"), Default: "10", Description: "慢查询定义的时间阈值（秒）", Mode: "dynamic", Category: "log"},
		{Name: "log_queries_not_using_indexes", Current: getStrConfig(instance.Config.LogQueriesNotUsingIndexes, "OFF"), Default: "OFF", Description: "是否记录未使用索引的查询", Mode: "dynamic", Category: "log"},

		// ========== 二进制日志 ==========
		{Name: "binlog_format", Current: getStrConfig(instance.Config.BinlogFormat, "ROW"), Default: "ROW", Description: "二进制日志格式：ROW/STATEMENT/MIXED", Mode: "dynamic", Category: "binlog"},
		{Name: "binlog_expire_logs_seconds", Current: getIntConfig(instance.Config.BinlogExpireLogs, 2592000), Default: "2592000", Description: "二进制日志过期时间（秒），默认30天", Mode: "dynamic", Category: "binlog"},
		{Name: "sync_binlog", Current: getIntConfig(instance.Config.SyncBinlog, 1), Default: "1", Description: "二进制日志同步策略：0=由OS决定，1=每次提交同步，N=每N次提交同步", Mode: "dynamic", Category: "binlog"},

		// ========== 复制相关 ==========
		{Name: "slave_parallel_workers", Current: getIntConfig(instance.Config.SlaveParallelWorkers, 0), Default: "0", Description: "从库并行复制的工作线程数，0表示禁用", Mode: "restart", Category: "replication"},
		{Name: "slave_parallel_type", Current: getStrConfig(instance.Config.SlaveParallelType, "DATABASE"), Default: "DATABASE", Description: "并行复制类型：DATABASE/LOGICAL_CLOCK", Mode: "restart", Category: "replication"},

		// ========== 其他设置 ==========
		{Name: "default_time_zone", Current: getStrConfig(instance.Config.DefaultTimeZone, "SYSTEM"), Default: "SYSTEM", Description: "数据库默认时区", Mode: "dynamic", Category: "other"},
		{Name: "lower_case_table_names", Current: getIntConfig(instance.Config.LowerCaseTableNames, 0), Default: "0", Description: "表名大小写敏感：0=敏感，1=存储小写比较不敏感，2=存储原样比较不敏感", Mode: "restart", Category: "other"},
		{Name: "character_set_server", Current: getStrConfig(instance.Config.Charset, "utf8mb4"), Default: "utf8mb4", Description: "服务器默认字符集", Mode: "restart", Category: "other"},
		{Name: "collation_server", Current: getStrConfig(instance.Config.Collation, "utf8mb4_general_ci"), Default: "utf8mb4_general_ci", Description: "服务器默认排序规则", Mode: "restart", Category: "other"},
	}

	// 过滤：按分类
	if category != "" {
		var filtered []ConfigurationItem
		for _, cfg := range configs {
			if cfg.Category == category {
				filtered = append(filtered, cfg)
			}
		}
		configs = filtered
	}

	// 过滤：按搜索关键词
	if search != "" {
		search = strings.ToLower(search)
		var filtered []ConfigurationItem
		for _, cfg := range configs {
			if strings.Contains(strings.ToLower(cfg.Name), search) || strings.Contains(strings.ToLower(cfg.Description), search) {
				filtered = append(filtered, cfg)
			}
		}
		configs = filtered
	}

	// 分页逻辑
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "20"))
	offset := (page - 1) * size
	total := len(configs)

	var pagedConfigs []ConfigurationItem
	if offset < total {
		end := offset + size
		if end > total {
			end = total
		}
		pagedConfigs = configs[offset:end]
	}

	// 获取所有分类
	categories := []string{"connection", "innodb", "buffer", "query", "log", "binlog", "replication", "other"}

	response.Success(c, gin.H{
		"items":      pagedConfigs,
		"total":      total,
		"page":       page,
		"size":       size,
		"categories": categories,
	})
}

// 辅助函数：获取整数配置值
func getIntConfig(value int, defaultVal int) string {
	if value > 0 {
		return strconv.Itoa(value)
	}
	return strconv.Itoa(defaultVal)
}

// 辅助函数：获取字符串配置值
func getStrConfig(value string, defaultVal string) string {
	if value != "" {
		return value
	}
	return defaultVal
}

// UpdateConfigurationsRequest 更新配置请求
type UpdateConfigurationsRequest struct {
	Configs map[string]string `json:"configs" binding:"required"`
}

// UpdateConfigurations 更新实例配置参数
func (h *InstanceHandler) UpdateConfigurations(c *gin.Context) {
	id := c.Param("id")
	instanceID, err := uuid.Parse(id)
	if err != nil {
		response.BadRequest(c, "无效的实例ID")
		return
	}

	var req UpdateConfigurationsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "请求参数错误")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, instanceID).Error; err != nil {
		response.NotFound(c, "实例不存在")
		return
	}

	config := instance.Config
	var changes []string

	for key, value := range req.Configs {
		switch key {
		case "max_connections":
			if v, err := strconv.Atoi(value); err == nil {
				config.MaxConnections = v
				changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
			}
		case "innodb_buffer_pool_size":
			config.InnodbBufferPoolSize = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "query_cache_size":
			config.QueryCacheSize = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "slow_query_log":
			config.SlowQueryLog = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "long_query_time":
			config.LongQueryTime = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "max_execution_time":
			if v, err := strconv.Atoi(value); err == nil {
				config.MaxExecutionTime = v
				changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
			}
		case "default_time_zone":
			config.DefaultTimeZone = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "innodb_log_buffer_size":
			config.InnodbLogBufferSize = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "innodb_io_capacity":
			if v, err := strconv.Atoi(value); err == nil {
				config.InnodbIOCapacity = v
				changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
			}
		case "innodb_read_io_threads":
			if v, err := strconv.Atoi(value); err == nil {
				config.InnodbReadIOThreads = v
				changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
			}
		case "innodb_write_io_threads":
			if v, err := strconv.Atoi(value); err == nil {
				config.InnodbWriteIOThreads = v
				changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
			}
		case "tmp_table_size":
			config.TmpTableSize = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		case "max_heap_table_size":
			config.MaxHeapTableSize = value
			changes = append(changes, fmt.Sprintf("%s -> %s", key, value))
		}
	}

	instance.Config = config
	if err := database.DB.Save(&instance).Error; err != nil {
		response.InternalServerError(c, "保存配置失败")
		return
	}

	// 创建审计日志
	if len(changes) > 0 {
		userID, _ := middleware.GetUserID(c)

		var details json.RawMessage
		detailsMap := map[string]string{
			"changes": fmt.Sprintf("%v", changes),
		}
		if b, err := json.Marshal(detailsMap); err == nil {
			details = b
		}

		auditLog := &models.AuditLog{
			UserID:       &userID,
			Action:       "update_config",
			ResourceType: "instance",
			ResourceID:   &instance.ID,
			ResourceName: instance.Name,
			IPAddress:    c.ClientIP(),
			UserAgent:    c.Request.UserAgent(),
			Details:      details,
		}
		database.DB.Create(auditLog)
	}

	response.Success(c, nil)
}

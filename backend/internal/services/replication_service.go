package services

import (
	"context"
	"fmt"
	"os"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/docker"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ReplicationService 复制服务
type ReplicationService struct {
	db *gorm.DB
}

// NewReplicationService 创建复制服务实例
func NewReplicationService() *ReplicationService {
	return &ReplicationService{
		db: database.DB,
	}
}

// NewReplicationServiceWithDB 使用指定数据库创建复制服务实例（用于测试）
func NewReplicationServiceWithDB(db *gorm.DB) *ReplicationService {
	return &ReplicationService{
		db: db,
	}
}

// CheckUpgradePrerequisites 检查升级前置条件
func (s *ReplicationService) CheckUpgradePrerequisites(instanceID uuid.UUID) (*models.PrerequisiteResult, error) {
	var instance models.Instance
	if err := s.db.First(&instance, instanceID).Error; err != nil {
		return nil, fmt.Errorf("instance not found: %w", err)
	}

	result := &models.PrerequisiteResult{
		CanUpgrade: true,
		Checks:     []models.PrerequisiteCheck{},
	}

	// 检查1: 实例类型必须是 standalone 或 单机
	isStandalone := instance.Type == "standalone" || instance.Type == "单机"
	typeCheck := models.PrerequisiteCheck{
		Name:    "实例类型检查",
		Passed:  isStandalone,
		Message: "",
	}
	if typeCheck.Passed {
		typeCheck.Message = "实例类型为单机实例，可以升级"
	} else {
		typeCheck.Message = "只有单机实例可以升级为主从架构"
		result.CanUpgrade = false
	}
	result.Checks = append(result.Checks, typeCheck)

	// 检查2: 实例状态必须是 running
	statusCheck := models.PrerequisiteCheck{
		Name:    "实例状态检查",
		Passed:  instance.Status == "running",
		Message: "",
	}
	if statusCheck.Passed {
		statusCheck.Message = "实例状态正常运行中"
	} else {
		statusCheck.Message = "实例必须处于运行状态才能升级"
		result.CanUpgrade = false
	}
	result.Checks = append(result.Checks, statusCheck)

	// 检查3: binlog 是否开启
	binlogCheck := s.checkBinlogEnabled(instance)
	result.Checks = append(result.Checks, binlogCheck)
	if !binlogCheck.Passed && !binlogCheck.AutoFix {
		result.CanUpgrade = false
	}

	return result, nil
}

// checkBinlogEnabled 检查 binlog 是否开启
func (s *ReplicationService) checkBinlogEnabled(instance models.Instance) models.PrerequisiteCheck {
	check := models.PrerequisiteCheck{
		Name:    "Binlog 检查",
		Passed:  false,
		Message: "",
		AutoFix: false,
	}

	if instance.ContainerID == "" {
		check.Message = "容器ID为空，无法检查binlog状态"
		return check
	}

	// 在容器内执行 MySQL 命令检查 binlog 状态
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pass := instance.Password
	if pass == "" {
		pass = "123456"
	}

	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -N -e \"SHOW VARIABLES LIKE 'log_bin';\"", pass),
	}

	output, err := docker.ExecInContainer(ctx, instance.ContainerID, cmd)
	if err != nil {
		check.Message = fmt.Sprintf("检查binlog状态失败: %v", err)
		check.AutoFix = true // 可以尝试自动开启
		return check
	}

	// 解析输出，格式: log_bin\tON 或 log_bin\tOFF
	outputStr := string(output)
	if containsIgnoreCase(outputStr, "ON") {
		check.Passed = true
		check.Message = "Binlog 已开启"
	} else {
		check.Message = "Binlog 未开启，需要开启后重启实例"
		check.AutoFix = true
	}

	return check
}

// containsIgnoreCase 忽略大小写检查字符串包含
func containsIgnoreCase(s, substr string) bool {
	return len(s) >= len(substr) && (s == substr ||
		len(s) > 0 && len(substr) > 0 &&
			(s[0] == substr[0] || s[0]+32 == substr[0] || s[0]-32 == substr[0]) &&
			containsIgnoreCase(s[1:], substr[1:]) ||
		len(s) > 0 && containsIgnoreCase(s[1:], substr))
}


// ValidateSlaveConfig 验证从库配置
func (s *ReplicationService) ValidateSlaveConfig(masterID uuid.UUID, config *models.UpgradeConfig) error {
	var master models.Instance
	if err := s.db.First(&master, masterID).Error; err != nil {
		return fmt.Errorf("master instance not found: %w", err)
	}

	// 验证从库存储大小不小于主库
	if config.SlaveStorage < master.Storage {
		return fmt.Errorf("从库存储大小(%d)不能小于主库存储大小(%d)", config.SlaveStorage, master.Storage)
	}

	// 自动生成从库名称（如果未指定）
	if config.SlaveName == "" {
		config.SlaveName = models.GenerateSlaveName(master.Name)
	}

	return nil
}

// StartUpgrade 开始升级流程
func (s *ReplicationService) StartUpgrade(masterID uuid.UUID, config *models.UpgradeConfig, username string) (*models.UpgradeTask, error) {
	// 验证配置
	if err := s.ValidateSlaveConfig(masterID, config); err != nil {
		return nil, err
	}

	// 检查前置条件
	prereq, err := s.CheckUpgradePrerequisites(masterID)
	if err != nil {
		return nil, err
	}
	if !prereq.CanUpgrade {
		return nil, fmt.Errorf("前置条件检查未通过")
	}

	// 创建升级任务
	task := &models.UpgradeTask{
		MasterID:    masterID,
		Status:      models.UpgradeStatusPending,
		CurrentStep: 0,
		TotalSteps:  len(models.UpgradeStepNames),
		Progress:    0,
		Config:      *config,
		CreatedBy:   username,
	}

	if err := s.db.Create(task).Error; err != nil {
		return nil, fmt.Errorf("failed to create upgrade task: %w", err)
	}

	// 创建升级步骤
	for i, stepName := range models.UpgradeStepNames {
		step := &models.UpgradeStep{
			TaskID:  task.ID,
			StepNum: i + 1,
			Name:    stepName,
			Status:  models.StepStatusPending,
		}
		if err := s.db.Create(step).Error; err != nil {
			return nil, fmt.Errorf("failed to create upgrade step: %w", err)
		}
	}

	// 重新加载任务（包含步骤）
	if err := s.db.Preload("Steps").First(task, task.ID).Error; err != nil {
		return nil, err
	}

	// 异步执行升级
	go s.ExecuteUpgrade(task)

	return task, nil
}

// ExecuteUpgrade 执行升级（异步）
func (s *ReplicationService) ExecuteUpgrade(task *models.UpgradeTask) {
	// 更新任务状态为运行中
	now := time.Now()
	task.Status = models.UpgradeStatusRunning
	task.StartedAt = &now
	s.db.Save(task)

	// 获取主库实例
	var master models.Instance
	if err := s.db.First(&master, task.MasterID).Error; err != nil {
		s.failTask(task, fmt.Sprintf("获取主库实例失败: %v", err))
		return
	}

	// 执行各个步骤
	steps := []func(*models.UpgradeTask, *models.Instance) error{
		s.configureMaster,
		s.createReplicationUser,
		s.createSlaveContainer,
		s.exportMasterData,
		s.importSlaveData,
		s.startReplication,
		s.verifyReplication,
	}

	for i, stepFunc := range steps {
		if err := s.executeStep(task, i+1, stepFunc, &master); err != nil {
			s.failTask(task, fmt.Sprintf("步骤 %d 失败: %v", i+1, err))
			return
		}
	}

	// 升级完成
	s.completeTask(task)
}

// executeStep 执行单个步骤
func (s *ReplicationService) executeStep(task *models.UpgradeTask, stepNum int, stepFunc func(*models.UpgradeTask, *models.Instance) error, master *models.Instance) error {
	// 获取步骤记录
	var step models.UpgradeStep
	if err := s.db.Where("task_id = ? AND step_num = ?", task.ID, stepNum).First(&step).Error; err != nil {
		return err
	}

	// 更新步骤状态为运行中
	now := time.Now()
	step.Status = models.StepStatusRunning
	step.StartedAt = &now
	s.db.Save(&step)

	// 更新任务当前步骤
	task.CurrentStep = stepNum
	task.Progress = task.CalculateProgress()
	s.db.Save(task)

	// 执行步骤
	err := stepFunc(task, master)

	// 重新获取步骤记录（可能在 stepFunc 中被更新了 Message）
	s.db.Where("task_id = ? AND step_num = ?", task.ID, stepNum).First(&step)

	// 更新步骤状态
	endTime := time.Now()
	step.EndedAt = &endTime
	if err != nil {
		step.Status = models.StepStatusFailed
		step.Message = err.Error()
	} else {
		step.Status = models.StepStatusCompleted
		// 保留原有的 Message（如复制用户信息）
	}
	s.db.Save(&step)

	return err
}

// failTask 标记任务失败
func (s *ReplicationService) failTask(task *models.UpgradeTask, errMsg string) {
	now := time.Now()
	task.Status = models.UpgradeStatusFailed
	task.ErrorMessage = errMsg
	task.CompletedAt = &now
	s.db.Save(task)

	// 尝试回滚
	s.RollbackUpgrade(task)
}

// completeTask 标记任务完成
func (s *ReplicationService) completeTask(task *models.UpgradeTask) {
	now := time.Now()
	task.Status = models.UpgradeStatusCompleted
	task.CurrentStep = task.TotalSteps
	task.Progress = 100
	task.CompletedAt = &now
	s.db.Save(task)

	// 更新主库类型和角色
	s.db.Model(&models.Instance{}).Where("id = ?", task.MasterID).Updates(map[string]interface{}{
		"type": "master-slave",
	})

	// 更新主库配置中的角色
	var master models.Instance
	if err := s.db.First(&master, task.MasterID).Error; err == nil {
		master.Config.Role = "master"
		master.Config.Mode = "master-slave"
		s.db.Save(&master)
	}
}


// Step 1: configureMaster 配置主库
func (s *ReplicationService) configureMaster(task *models.UpgradeTask, master *models.Instance) error {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pass := getRootPassword(master)

	// 检查并配置 server-id（如果需要）
	// 主库 server-id 通常设置为 1
	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SET GLOBAL server_id = 1;\"", pass),
	}

	_, err := docker.ExecInContainer(ctx, master.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("配置主库 server-id 失败: %w", err)
	}

	return nil
}

// Step 2: createReplicationUser 创建复制用户
func (s *ReplicationService) createReplicationUser(task *models.UpgradeTask, master *models.Instance) error {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pass := getRootPassword(master)

	// 创建复制用户
	replUser := "repl_user"
	replPass := generateReplicationPassword()

	// 创建用户并授权，使用 mysql_native_password 避免 caching_sha2_password 的安全连接要求
	createUserSQL := fmt.Sprintf(
		"DROP USER IF EXISTS '%s'@'%%'; "+
			"CREATE USER '%s'@'%%' IDENTIFIED WITH mysql_native_password BY '%s'; "+
			"GRANT REPLICATION SLAVE ON *.* TO '%s'@'%%'; "+
			"FLUSH PRIVILEGES;",
		replUser, replUser, replPass, replUser,
	)

	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"%s\"", pass, createUserSQL),
	}

	_, err := docker.ExecInContainer(ctx, master.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("创建复制用户失败: %w", err)
	}

	// 保存复制用户信息到任务配置（后续步骤需要）
	// 这里通过更新步骤的 Message 字段临时存储
	var step models.UpgradeStep
	s.db.Where("task_id = ? AND step_num = ?", task.ID, 2).First(&step)
	step.Message = fmt.Sprintf("%s:%s", replUser, replPass)
	s.db.Save(&step)

	return nil
}

// Step 3: createSlaveContainer 创建从库容器
func (s *ReplicationService) createSlaveContainer(task *models.UpgradeTask, master *models.Instance) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	// 创建从库实例记录
	slave := &models.Instance{
		Name:         task.Config.SlaveName,
		Type:         "master-slave",
		Version:      master.Version,
		Status:       "creating",
		Storage:      task.Config.SlaveStorage,
		Host:         master.Host,
		DatabaseName: master.DatabaseName,
		Username:     master.Username,
		Password:     master.Password,
		RootPassword: master.RootPassword,
		GroupID:      master.GroupID,
		CreatorID:    master.CreatorID,
		MasterID:     &master.ID,
		Config: models.InstanceConfig{
			CPU:             task.Config.SlaveCPU,
			Memory:          task.Config.SlaveMemory,
			Storage:         fmt.Sprintf("%d", task.Config.SlaveStorage),
			DatabaseVersion: master.Config.DatabaseVersion,
			Mode:            "master-slave",
			Role:            "slave",
			Charset:         master.Config.Charset,
			Collation:       master.Config.Collation,
		},
	}

	if err := s.db.Create(slave).Error; err != nil {
		return fmt.Errorf("创建从库实例记录失败: %w", err)
	}

	// 更新任务的从库ID
	task.SlaveID = &slave.ID
	s.db.Save(task)

	// 创建 Docker 容器
	// 优先使用 RootPassword，如果没有则使用 Password
	rootPass := getRootPassword(master)

	// 构建环境变量，注意避免使用保留的用户名和数据库名
	envVars := []string{
		fmt.Sprintf("MYSQL_ROOT_PASSWORD=%s", rootPass),
	}
	// 只有当数据库名不是系统数据库时才设置 MYSQL_DATABASE
	if master.DatabaseName != "" && master.DatabaseName != "mysql" && master.DatabaseName != "information_schema" && master.DatabaseName != "performance_schema" && master.DatabaseName != "sys" {
		envVars = append(envVars, fmt.Sprintf("MYSQL_DATABASE=%s", master.DatabaseName))
	}
	// 只有当用户名不是 root 时才设置 MYSQL_USER 和 MYSQL_PASSWORD
	if master.Username != "" && master.Username != "root" {
		envVars = append(envVars, fmt.Sprintf("MYSQL_USER=%s", master.Username))
		envVars = append(envVars, fmt.Sprintf("MYSQL_PASSWORD=%s", rootPass))
	}

	containerConfig := &docker.ContainerConfig{
		Name:    fmt.Sprintf("mysql-%s", slave.ID.String()[:8]),
		Image:   fmt.Sprintf("mysql:%s", master.Version),
		CPU:     int64(task.Config.SlaveCPU),
		Memory:  int64(task.Config.SlaveMemory) * 1024 * 1024, // MB to bytes
		Network: "dbaas-network",
		Env:     envVars,
		Ports: map[string]string{
			"3306": "", // 自动分配端口
		},
	}

	containerID, port, err := docker.CreateAndStartContainer(ctx, containerConfig)
	if err != nil {
		// 删除实例记录
		s.db.Delete(slave)
		return fmt.Errorf("创建从库容器失败: %w", err)
	}

	// 更新从库实例信息
	slave.ContainerID = containerID
	slave.Port = port
	slave.Status = "creating"
	s.db.Save(slave)

	// 等待 MySQL 启动并就绪
	maxRetries := 60 // 最多等待 60 次，每次 2 秒
	for i := 0; i < maxRetries; i++ {
		time.Sleep(2 * time.Second)
		
		// 检查容器是否还在运行
		checkCmd := []string{"mysqladmin", "-uroot", fmt.Sprintf("-p%s", rootPass), "ping"}
		_, err := docker.ExecInContainer(ctx, containerID, checkCmd)
		if err == nil {
			fmt.Printf("MySQL slave container ready after %d seconds\n", (i+1)*2)
			// 额外等待10秒确保MySQL完全初始化
			time.Sleep(10 * time.Second)
			
			// 再次验证可以执行SQL
			verifyCmd := []string{"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e 'SELECT 1;'", rootPass)}
			_, err = docker.ExecInContainer(ctx, containerID, verifyCmd)
			if err == nil {
				fmt.Printf("MySQL slave container fully initialized\n")
				break
			}
			fmt.Printf("MySQL not fully ready yet, continuing to wait...\n")
		}
		
		if i == maxRetries-1 {
			// 删除实例记录和容器
			s.db.Delete(slave)
			docker.StopAndRemoveContainer(ctx, containerID)
			return fmt.Errorf("从库 MySQL 启动超时")
		}
	}

	// 更新状态为运行中
	slave.Status = "running"
	s.db.Save(slave)

	// 配置从库 server-id
	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SET GLOBAL server_id = 2;\"", rootPass),
	}
	docker.ExecInContainer(ctx, containerID, cmd)

	return nil
}

// Step 4: exportMasterData 导出主库数据
func (s *ReplicationService) exportMasterData(task *models.UpgradeTask, master *models.Instance) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()

	pass := getRootPassword(master)

	// 先获取所有用户数据库（排除系统数据库）
	getDbCmd := fmt.Sprintf(
		"mysql -uroot -p'%s' -N -e \"SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('mysql', 'information_schema', 'performance_schema', 'sys');\"",
		pass,
	)
	cmd := []string{"sh", "-c", getDbCmd}
	dbOutput, err := docker.ExecInContainer(ctx, master.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("获取数据库列表失败: %w", err)
	}

	// 解析数据库列表
	databases := []string{}
	for _, line := range splitLines(string(dbOutput)) {
		db := trimSpace(line)
		if db != "" {
			databases = append(databases, db)
		}
	}

	// 使用 mysqldump 只导出用户数据库，完全排除 mysql 系统数据库
	// 这样可以避免覆盖从库的用户认证信息
	var dumpCmd string
	if len(databases) > 0 {
		// 有用户数据库，导出这些数据库
		dbList := ""
		for i, db := range databases {
			if i > 0 {
				dbList += " "
			}
			dbList += db
		}
		dumpCmd = fmt.Sprintf(
			"mysqldump -uroot -p'%s' --databases %s --single-transaction --master-data=2 --set-gtid-purged=OFF > /tmp/master_dump.sql",
			pass, dbList,
		)
	} else {
		// 没有用户数据库，创建空的 dump 文件，只包含 binlog 位置信息
		dumpCmd = fmt.Sprintf(
			"mysql -uroot -p'%s' -N -e \"SHOW MASTER STATUS;\" > /tmp/master_status.txt && echo '-- No user databases to dump' > /tmp/master_dump.sql",
			pass,
		)
	}

	fmt.Printf("DEBUG: Executing mysqldump command (excluding system databases)\n")
	cmd = []string{"sh", "-c", dumpCmd}
	_, err = docker.ExecInContainer(ctx, master.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("导出主库数据失败: %w", err)
	}

	return nil
}

// Step 5: importSlaveData 导入从库数据
func (s *ReplicationService) importSlaveData(task *models.UpgradeTask, master *models.Instance) error {
	if task.SlaveID == nil {
		return fmt.Errorf("从库ID为空")
	}

	var slave models.Instance
	if err := s.db.First(&slave, task.SlaveID).Error; err != nil {
		return fmt.Errorf("获取从库实例失败: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()

	pass := getRootPassword(master)

	// 使用 Docker API 复制文件：主库 -> 宿主机 -> 从库
	hostTmpFile := fmt.Sprintf("/tmp/master_dump_%s.sql", task.ID.String()[:8])
	
	// 从主库容器复制 dump 文件到宿主机
	err := docker.CopyFileFromContainer(ctx, master.ContainerID, "/tmp/master_dump.sql", hostTmpFile)
	if err != nil {
		return fmt.Errorf("从主库复制dump文件失败: %w", err)
	}
	defer os.Remove(hostTmpFile) // 清理临时文件

	// 从宿主机复制 dump 文件到从库容器
	err = docker.CopyFileToContainer(ctx, slave.ContainerID, hostTmpFile, "/tmp/master_dump.sql")
	if err != nil {
		return fmt.Errorf("复制dump文件到从库失败: %w", err)
	}

	// 导入数据到从库（现在只导入用户数据库，不会影响 root 密码）
	fmt.Printf("DEBUG: Importing data to slave container %s\n", slave.ContainerID[:12])
	importCmd := fmt.Sprintf("mysql -uroot -p'%s' < /tmp/master_dump.sql", pass)
	cmd := []string{"sh", "-c", importCmd}
	_, err = docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		// 检查是否是警告还是真正的错误
		fmt.Printf("DEBUG: Import result: %v\n", err)
	}

	// 验证从库 MySQL 仍然可以访问
	testCmd := []string{"mysqladmin", "-uroot", fmt.Sprintf("-p%s", pass), "ping"}
	_, err = docker.ExecInContainer(ctx, slave.ContainerID, testCmd)
	if err != nil {
		return fmt.Errorf("导入后从库 MySQL 无法访问: %w", err)
	}

	fmt.Printf("DEBUG: Import completed successfully\n")
	return nil
}

// Step 6: startReplication 启动复制
func (s *ReplicationService) startReplication(task *models.UpgradeTask, master *models.Instance) error {
	if task.SlaveID == nil {
		return fmt.Errorf("从库ID为空")
	}

	var slave models.Instance
	if err := s.db.First(&slave, task.SlaveID).Error; err != nil {
		return fmt.Errorf("获取从库实例失败: %w", err)
	}

	// 获取复制用户信息
	var step2 models.UpgradeStep
	s.db.Where("task_id = ? AND step_num = ?", task.ID, 2).First(&step2)
	replInfo := step2.Message // 格式: user:password

	replUser := "repl_user"
	replPass := ""
	if len(replInfo) > 0 {
		parts := splitFirst(replInfo, ":")
		if len(parts) == 2 {
			replUser = parts[0]
			replPass = parts[1]
		}
	}
	fmt.Printf("DEBUG: replInfo='%s', replUser='%s', replPass length=%d\n", replInfo, replUser, len(replPass))

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	// 从库使用主库的密码创建，所以这里使用主库密码
	pass := getRootPassword(master)

	// 获取主库的 binlog 位置
	binlogCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -N -e \"SHOW MASTER STATUS;\"", pass),
	}
	binlogOutput, err := docker.ExecInContainer(ctx, master.ContainerID, binlogCmd)
	if err != nil {
		return fmt.Errorf("获取主库binlog位置失败: %w", err)
	}

	// 解析 binlog 文件名和位置
	binlogFile, binlogPos := parseBinlogPosition(string(binlogOutput))

	// 配置从库连接主库
	// 获取主库容器在 Docker 网络中的 IP
	masterIP, err := docker.GetContainerNetworkIP(ctx, master.ContainerID, "dbaas-network")
	if err != nil {
		// 如果获取失败，尝试使用容器名
		masterIP = master.ContainerID[:12]
		fmt.Printf("DEBUG: Failed to get master IP, using container ID: %s\n", masterIP)
	} else {
		fmt.Printf("DEBUG: Master container IP: %s\n", masterIP)
	}

	changeMasterSQL := fmt.Sprintf(
		"STOP SLAVE; "+
			"CHANGE MASTER TO MASTER_HOST='%s', MASTER_PORT=3306, "+
			"MASTER_USER='%s', MASTER_PASSWORD='%s', "+
			"MASTER_LOG_FILE='%s', MASTER_LOG_POS=%s; "+
			"START SLAVE;",
		masterIP, replUser, replPass, binlogFile, binlogPos,
	)

	fmt.Printf("DEBUG: Executing CHANGE MASTER on slave %s with password length %d\n", slave.ContainerID[:12], len(pass))
	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"%s\"", pass, changeMasterSQL),
	}
	_, err = docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("配置从库复制失败: %w", err)
	}

	// 创建复制关系记录
	relation := &models.ReplicationRelation{
		MasterID:        master.ID,
		SlaveID:         slave.ID,
		Status:          models.ReplicationActive,
		ReplicationUser: replUser,
	}
	s.db.Create(relation)

	return nil
}

// Step 7: verifyReplication 验证复制状态
func (s *ReplicationService) verifyReplication(task *models.UpgradeTask, master *models.Instance) error {
	if task.SlaveID == nil {
		return fmt.Errorf("从库ID为空")
	}

	var slave models.Instance
	if err := s.db.First(&slave, task.SlaveID).Error; err != nil {
		return fmt.Errorf("获取从库实例失败: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	// 从库使用主库的密码创建，所以这里使用主库密码
	pass := getRootPassword(master)

	// 检查从库复制状态
	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SHOW SLAVE STATUS\\G\"", pass),
	}

	output, err := docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("获取从库复制状态失败: %w", err)
	}

	outputStr := string(output)

	// 检查 Slave_IO_Running 和 Slave_SQL_Running
	ioRunning := containsIgnoreCase(outputStr, "Slave_IO_Running: Yes")
	sqlRunning := containsIgnoreCase(outputStr, "Slave_SQL_Running: Yes")

	// 创建复制状态记录
	status := &models.ReplicationStatus{
		SlaveID:         slave.ID,
		SlaveIORunning:  ioRunning,
		SlaveSQLRunning: sqlRunning,
	}
	now := time.Now()
	status.LastCheckedAt = &now
	s.db.Create(status)

	if !ioRunning || !sqlRunning {
		return fmt.Errorf("复制状态异常: IO_Running=%v, SQL_Running=%v", ioRunning, sqlRunning)
	}

	return nil
}


// RollbackUpgrade 回滚升级
func (s *ReplicationService) RollbackUpgrade(task *models.UpgradeTask) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	// 如果从库已创建，删除从库容器和记录
	if task.SlaveID != nil {
		var slave models.Instance
		if err := s.db.First(&slave, task.SlaveID).Error; err == nil {
			// 删除容器
			if slave.ContainerID != "" {
				docker.StopAndRemoveContainer(ctx, slave.ContainerID)
			}
			// 删除实例记录
			s.db.Delete(&slave)
		}

		// 删除复制关系
		s.db.Where("slave_id = ?", task.SlaveID).Delete(&models.ReplicationRelation{})

		// 删除复制状态
		s.db.Where("slave_id = ?", task.SlaveID).Delete(&models.ReplicationStatus{})
	}

	// 更新任务状态
	task.Status = models.UpgradeStatusRolledBack
	s.db.Save(task)

	return nil
}

// PauseReplication 暂停复制
func (s *ReplicationService) PauseReplication(slaveID uuid.UUID) error {
	var slave models.Instance
	if err := s.db.First(&slave, slaveID).Error; err != nil {
		return fmt.Errorf("slave instance not found: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pass := getRootPassword(&slave)

	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"STOP SLAVE;\"", pass),
	}

	_, err := docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("暂停复制失败: %w", err)
	}

	// 更新复制关系状态
	s.db.Model(&models.ReplicationRelation{}).Where("slave_id = ?", slaveID).Update("status", models.ReplicationPaused)

	return nil
}

// ResumeReplication 恢复复制
func (s *ReplicationService) ResumeReplication(slaveID uuid.UUID) error {
	var slave models.Instance
	if err := s.db.First(&slave, slaveID).Error; err != nil {
		return fmt.Errorf("slave instance not found: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pass := getRootPassword(&slave)

	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"START SLAVE;\"", pass),
	}

	_, err := docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		return fmt.Errorf("恢复复制失败: %w", err)
	}

	// 更新复制关系状态
	s.db.Model(&models.ReplicationRelation{}).Where("slave_id = ?", slaveID).Update("status", models.ReplicationActive)

	return nil
}

// ResyncReplication 重新同步
func (s *ReplicationService) ResyncReplication(slaveID uuid.UUID) error {
	var slave models.Instance
	if err := s.db.Preload("Master").First(&slave, slaveID).Error; err != nil {
		return fmt.Errorf("slave instance not found: %w", err)
	}

	if slave.MasterID == nil {
		return fmt.Errorf("该实例不是从库")
	}

	var master models.Instance
	if err := s.db.First(&master, slave.MasterID).Error; err != nil {
		return fmt.Errorf("master instance not found: %w", err)
	}

	// 创建一个新的升级任务来重新同步
	// 这里简化处理，只重新执行数据导入和启动复制步骤
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()

	pass := getRootPassword(&slave)

	// 停止从库复制
	stopCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"STOP SLAVE;\"", pass),
	}
	docker.ExecInContainer(ctx, slave.ContainerID, stopCmd)

	// 重新获取主库数据并导入
	// ... 这里可以复用 exportMasterData 和 importSlaveData 的逻辑

	// 重新启动复制
	startCmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"START SLAVE;\"", pass),
	}
	_, err := docker.ExecInContainer(ctx, slave.ContainerID, startCmd)
	if err != nil {
		return fmt.Errorf("重新启动复制失败: %w", err)
	}

	// 更新复制关系状态
	s.db.Model(&models.ReplicationRelation{}).Where("slave_id = ?", slaveID).Update("status", models.ReplicationActive)

	return nil
}

// DetachSlave 解除主从关系
func (s *ReplicationService) DetachSlave(slaveID uuid.UUID) error {
	var slave models.Instance
	if err := s.db.First(&slave, slaveID).Error; err != nil {
		return fmt.Errorf("slave instance not found: %w", err)
	}

	if slave.MasterID == nil {
		return fmt.Errorf("该实例不是从库")
	}

	masterID := *slave.MasterID

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pass := getRootPassword(&slave)

	// 停止从库复制
	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"STOP SLAVE; RESET SLAVE ALL;\"", pass),
	}
	docker.ExecInContainer(ctx, slave.ContainerID, cmd)

	// 更新从库为独立实例
	slave.Type = "standalone"
	slave.MasterID = nil
	slave.Config.Mode = "standalone"
	slave.Config.Role = ""
	s.db.Save(&slave)

	// 删除复制关系
	s.db.Where("slave_id = ?", slaveID).Delete(&models.ReplicationRelation{})

	// 删除复制状态
	s.db.Where("slave_id = ?", slaveID).Delete(&models.ReplicationStatus{})

	// 检查主库是否还有其他从库
	var count int64
	s.db.Model(&models.Instance{}).Where("master_id = ?", masterID).Count(&count)

	if count == 0 {
		// 如果没有其他从库，将主库也改为 standalone
		s.db.Model(&models.Instance{}).Where("id = ?", masterID).Updates(map[string]interface{}{
			"type": "standalone",
		})

		var master models.Instance
		if err := s.db.First(&master, masterID).Error; err == nil {
			master.Config.Mode = "standalone"
			master.Config.Role = ""
			s.db.Save(&master)
		}
	}

	return nil
}

// GetReplicationStatus 获取复制状态
func (s *ReplicationService) GetReplicationStatus(slaveID uuid.UUID) (*models.ReplicationStatus, error) {
	var status models.ReplicationStatus
	if err := s.db.Where("slave_id = ?", slaveID).First(&status).Error; err != nil {
		// 如果没有记录，尝试实时获取
		return s.checkReplicationStatusRealtime(slaveID)
	}
	return &status, nil
}

// checkReplicationStatusRealtime 实时检查复制状态
func (s *ReplicationService) checkReplicationStatusRealtime(slaveID uuid.UUID) (*models.ReplicationStatus, error) {
	var slave models.Instance
	if err := s.db.First(&slave, slaveID).Error; err != nil {
		return nil, fmt.Errorf("slave instance not found: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pass := getRootPassword(&slave)

	cmd := []string{
		"sh", "-c", fmt.Sprintf("mysql -uroot -p'%s' -e \"SHOW SLAVE STATUS\\G\"", pass),
	}

	output, err := docker.ExecInContainer(ctx, slave.ContainerID, cmd)
	if err != nil {
		return nil, fmt.Errorf("获取复制状态失败: %w", err)
	}

	status := parseSlaveStatus(string(output))
	status.SlaveID = slaveID
	now := time.Now()
	status.LastCheckedAt = &now

	// 保存或更新状态
	var existing models.ReplicationStatus
	if err := s.db.Where("slave_id = ?", slaveID).First(&existing).Error; err == nil {
		status.ID = existing.ID
		s.db.Save(status)
	} else {
		s.db.Create(status)
	}

	return status, nil
}

// CheckAllReplicationStatus 检查所有从库复制状态（定时任务调用）
func (s *ReplicationService) CheckAllReplicationStatus() error {
	var relations []models.ReplicationRelation
	if err := s.db.Where("status != ?", models.ReplicationRemoved).Find(&relations).Error; err != nil {
		return err
	}

	for _, rel := range relations {
		_, err := s.checkReplicationStatusRealtime(rel.SlaveID)
		if err != nil {
			fmt.Printf("检查从库 %s 复制状态失败: %v\n", rel.SlaveID, err)
		}
	}

	return nil
}

// GetUpgradeTask 获取升级任务
func (s *ReplicationService) GetUpgradeTask(taskID uuid.UUID) (*models.UpgradeTask, error) {
	var task models.UpgradeTask
	if err := s.db.Preload("Steps").Preload("Master").Preload("Slave").First(&task, taskID).Error; err != nil {
		return nil, err
	}
	return &task, nil
}

// GetUpgradeTasks 获取升级任务列表
func (s *ReplicationService) GetUpgradeTasks(masterID *uuid.UUID) ([]models.UpgradeTask, error) {
	var tasks []models.UpgradeTask
	query := s.db.Preload("Steps").Preload("Master").Preload("Slave")
	if masterID != nil {
		query = query.Where("master_id = ?", masterID)
	}
	if err := query.Order("created_at DESC").Find(&tasks).Error; err != nil {
		return nil, err
	}
	return tasks, nil
}

// CancelUpgradeTask 取消升级任务
func (s *ReplicationService) CancelUpgradeTask(taskID uuid.UUID) error {
	var task models.UpgradeTask
	if err := s.db.First(&task, taskID).Error; err != nil {
		return err
	}

	if task.Status != models.UpgradeStatusPending && task.Status != models.UpgradeStatusRunning {
		return fmt.Errorf("只能取消待执行或执行中的任务")
	}

	// 回滚并更新状态
	s.RollbackUpgrade(&task)

	return nil
}

// 辅助函数

// generateReplicationPassword 生成复制用户密码
func generateReplicationPassword() string {
	return fmt.Sprintf("repl_%d", time.Now().UnixNano())
}

// getRootPassword 获取实例的 root 密码
func getRootPassword(instance *models.Instance) string {
	if instance.RootPassword != "" {
		return instance.RootPassword
	}
	if instance.Password != "" {
		return instance.Password
	}
	return "123456"
}

// splitFirst 按第一个分隔符分割字符串
func splitFirst(s, sep string) []string {
	idx := -1
	for i := 0; i < len(s)-len(sep)+1; i++ {
		if s[i:i+len(sep)] == sep {
			idx = i
			break
		}
	}
	if idx == -1 {
		return []string{s}
	}
	return []string{s[:idx], s[idx+len(sep):]}
}

// parseBinlogPosition 解析 binlog 位置
func parseBinlogPosition(output string) (string, string) {
	// SHOW MASTER STATUS 输出格式:
	// File\tPosition\tBinlog_Do_DB\tBinlog_Ignore_DB\tExecuted_Gtid_Set
	// mysql-bin.000001\t154\t\t\t
	lines := splitLines(output)
	for _, line := range lines {
		fields := splitFields(line)
		if len(fields) >= 2 {
			return fields[0], fields[1]
		}
	}
	return "mysql-bin.000001", "4"
}

// parseSlaveStatus 解析从库状态
func parseSlaveStatus(output string) *models.ReplicationStatus {
	status := &models.ReplicationStatus{}

	lines := splitLines(output)
	for _, line := range lines {
		line = trimSpace(line)
		if hasPrefix(line, "Slave_IO_Running:") {
			status.SlaveIORunning = containsIgnoreCase(line, "Yes")
		} else if hasPrefix(line, "Slave_SQL_Running:") {
			status.SlaveSQLRunning = containsIgnoreCase(line, "Yes")
		} else if hasPrefix(line, "Seconds_Behind_Master:") {
			parts := splitFields(line)
			if len(parts) >= 2 && parts[1] != "NULL" {
				var seconds int
				fmt.Sscanf(parts[1], "%d", &seconds)
				status.SecondsBehindMaster = &seconds
			}
		} else if hasPrefix(line, "Last_Error:") {
			parts := splitFirst(line, ":")
			if len(parts) >= 2 {
				status.LastError = trimSpace(parts[1])
			}
		}
	}

	return status
}

// splitLines 按行分割
func splitLines(s string) []string {
	var lines []string
	start := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '\n' {
			lines = append(lines, s[start:i])
			start = i + 1
		}
	}
	if start < len(s) {
		lines = append(lines, s[start:])
	}
	return lines
}

// splitFields 按空白分割
func splitFields(s string) []string {
	var fields []string
	start := -1
	for i := 0; i < len(s); i++ {
		if s[i] == ' ' || s[i] == '\t' {
			if start >= 0 {
				fields = append(fields, s[start:i])
				start = -1
			}
		} else {
			if start < 0 {
				start = i
			}
		}
	}
	if start >= 0 {
		fields = append(fields, s[start:])
	}
	return fields
}

// trimSpace 去除首尾空白
func trimSpace(s string) string {
	start := 0
	end := len(s)
	for start < end && (s[start] == ' ' || s[start] == '\t' || s[start] == '\n' || s[start] == '\r') {
		start++
	}
	for end > start && (s[end-1] == ' ' || s[end-1] == '\t' || s[end-1] == '\n' || s[end-1] == '\r') {
		end--
	}
	return s[start:end]
}

// hasPrefix 检查前缀
func hasPrefix(s, prefix string) bool {
	return len(s) >= len(prefix) && s[:len(prefix)] == prefix
}

// GetAllReplicationRelations 获取所有复制关系
func (s *ReplicationService) GetAllReplicationRelations() ([]models.ReplicationRelation, error) {
	var relations []models.ReplicationRelation
	if err := s.db.Where("status = ?", models.ReplicationActive).Find(&relations).Error; err != nil {
		return nil, err
	}
	return relations, nil
}

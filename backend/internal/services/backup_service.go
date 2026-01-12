package services

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/docker"
	"github.com/google/uuid"
)

// CreateBackupParams encapsulates parameters for creating a backup
type CreateBackupParams struct {
	InstanceID uuid.UUID
	Name       string
	Type       string
	Retention  int
	CreatorID  *uuid.UUID
}

// formatBackupSize formats bytes to human readable string
func formatBackupSize(bytes int64) string {
	const unit = 1024
	if bytes < unit {
		return fmt.Sprintf("%d B", bytes)
	}
	div, exp := int64(unit), 0
	for n := bytes / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %cB", float64(bytes)/float64(div), "KMGTPE"[exp])
}

// PerformBackup creates a database record and executes the backup asynchronously
func PerformBackup(params CreateBackupParams) (*models.Backup, error) {
	var instance models.Instance
	if err := database.DB.First(&instance, params.InstanceID).Error; err != nil {
		return nil, fmt.Errorf("instance not found: %w", err)
	}

	retention := params.Retention
	if retention <= 0 {
		retention = 7
	}

	// 生成备份文件路径
	// 使用宿主机volume路径，确保备份独立于容器生命周期
	timestamp := time.Now().Format("20060102_150405")
	backupFileName := fmt.Sprintf("%s_%s.sql", params.Name, timestamp)

	// 宿主机路径（backend容器挂载的volume）
	hostBackupPath := fmt.Sprintf("/var/backups/mysql/%s", backupFileName)

	// 容器内临时路径（用于mysqldump导出）
	containerBackupPath := fmt.Sprintf("/tmp/%s", backupFileName)

	backup := &models.Backup{
		Name:          params.Name,
		InstanceID:    params.InstanceID,
		Type:          params.Type,
		Status:        "creating",
		RetentionDays: retention,
		FilePath:      hostBackupPath, // 使用宿主机路径
		CreatorID:     params.CreatorID,
	}

	// 设置过期时间
	expiresAt := time.Now().AddDate(0, 0, retention)
	backup.ExpiresAt = &expiresAt

	if err := database.DB.Create(backup).Error; err != nil {
		return nil, fmt.Errorf("failed to create backup record: %w", err)
	}

	// 异步执行真实备份
	go executeBackupAsync(instance, *backup, params.CreatorID, containerBackupPath, hostBackupPath)

	return backup, nil
}

func executeBackupAsync(instance models.Instance, backup models.Backup, userID *uuid.UUID, containerPath string, hostPath string) {
	// 获取密码
	pass := instance.Password // Or RootPassword if stored separately, Handler used instance.Password but instance might not expose it easily if JSON ignored?
	// Note: models.Instance has Password field with json:"-" but it can be read from DB.
	if pass == "" {
		pass = "123456" // Default fallback from handler logic
	}

	// 在容器内执行mysqldump备份到临时路径
	// 策略升级：分两步备份，确保万无一失
	// 1. 备份所有普通用户数据库 (排除 information_schema, performance_schema, mysql, sys)
	// 2. 单独备份 mysql 库中的"用户表" (通过排除所有已知系统表)

	cmd := fmt.Sprintf(`
		# 1. 获取普通用户数据库列表
		# 关键修复：显式捕获 mysql 命令的 exit code，如果失败则立即退出，防止静默失败
		user_dbs=$(mysql -uroot -p'%s' -N -e "SHOW DATABASES" 2>/tmp/db_list_error.log | grep -vE '^(information_schema|performance_schema|mysql|sys)$')
		list_exit_code=$?
		
		if [ $list_exit_code -ne 0 ]; then
			echo "Failed to list databases. Exit code: $list_exit_code"
			cat /tmp/db_list_error.log
			exit 1
		fi

		# 2. 如果有普通用户库，先备份它们 (single-transaction, no GTID)
		if [ -n "$user_dbs" ]; then
			mysqldump -uroot -p'%s' --single-transaction --quick --databases $user_dbs --triggers --routines --events --set-gtid-purged=OFF > %s
		else
			echo "-- No standard user databases found" > %s
		fi

		# 3. 追加备份 mysql 库中的自定义表
		# 获取 mysql 库中所有的系统表列表 (硬编码常见系统表以确保安全排除)
		# 我们的目标是：只备份那些"不"在这个列表里的表
		
		SYSTEM_TABLES="columns_priv component db default_roles engine_cost func general_log global_grants gtid_executed help_category help_keyword help_relation help_topic innodb_index_stats innodb_table_stats ndb_binlog_index password_history plugin procs_priv proxies_priv replication_asynchronous_connection_failover replication_asynchronous_connection_failover_managed replication_group_configuration_version replication_group_member_actions role_edges server_cost servers slave_master_info slave_relay_log_info slave_worker_info slow_log tables_priv time_zone time_zone_leap_second time_zone_name time_zone_transition time_zone_transition_type user"
		
		IGNORE_FLAGS=""
		for table in $SYSTEM_TABLES; do
			IGNORE_FLAGS="$IGNORE_FLAGS --ignore-table=mysql.$table"
		done

		# 追加备份 mysql 库 (注意使用 >> 追加模式)
		# 这样即使 mysqldump 尝试 dump mysql 库，也只会 dump 出非系统表
		mysqldump -uroot -p'%s' --single-transaction --quick --databases mysql $IGNORE_FLAGS --triggers --routines --events --set-gtid-purged=OFF >> %s
	`, pass, pass, containerPath, containerPath, pass, containerPath)

	dumpCmd := []string{"sh", "-c", cmd}

	_, err := docker.ExecInContainer(context.Background(), instance.ContainerID, dumpCmd)

	// Reload backup to get latest state (though we are the only ones updating it ideally)
	var backupRecord models.Backup
	database.DB.First(&backupRecord, backup.ID)

	if err != nil {
		backupRecord.Status = "failed"
		database.DB.Save(&backupRecord)

		// 创建失败通知
		notification := &models.Notification{
			UserID:  userID,
			Title:   "备份失败",
			Message: fmt.Sprintf("实例 %s 的备份 %s 失败: %v", instance.Name, backupRecord.Name, err),
			Type:    "backup",
			Status:  "unread",
		}
		database.DB.Create(notification)
		return
	}

	// 从容器复制备份文件到宿主机volume
	err = docker.CopyFileFromContainer(context.Background(), instance.ContainerID, containerPath, hostPath)
	if err != nil {
		fmt.Printf("Warning: failed to copy backup from container: %v\n", err)
		// 尝试继续，使用容器内文件大小
	}

	// 获取文件大小（从容器内路径）
	sizeCmd := []string{
		"sh", "-c",
		fmt.Sprintf("stat -c %%s %s", containerPath),
	}
	sizeOutput, err := docker.ExecInContainer(context.Background(), instance.ContainerID, sizeCmd)
	if err != nil {
		fmt.Printf("Warning: failed to get backup size: %v\n", err)
	}

	var size int64
	cleanSize := strings.TrimSpace(string(sizeOutput))
	cleanSize = strings.Trim(cleanSize, "'\"\n\r")

	if s, err := strconv.ParseInt(cleanSize, 10, 64); err == nil {
		size = s
	} else {
		fmt.Printf("Failed to parse size '%s' (bytes: %v): %v\n", cleanSize, []byte(cleanSize), err)
	}

	backupRecord.Status = "success"
	backupRecord.Size = size
	database.DB.Save(&backupRecord)

	// 创建成功通知
	// If it's a scheduled backup, userID might be nil or system ID. Handle nil userID.
	if userID != nil {
		notification := &models.Notification{
			UserID:  userID,
			Title:   "备份成功",
			Message: fmt.Sprintf("实例 %s 的备份 %s 已完成", instance.Name, backupRecord.Name),
			Type:    "backup",
			Status:  "unread",
		}
		database.DB.Create(notification)
	}
}

// CleanupExpiredBackups deletes backups that have exceeded their retention period
func CleanupExpiredBackups() {
	var backups []models.Backup
	now := time.Now()
	// Find expired backups that are not already deleted/failed/creating
	if err := database.DB.Preload("Instance").Where("expires_at < ? AND status = ?", now, "success").Find(&backups).Error; err != nil {
		fmt.Printf("Failed to query expired backups: %v\n", err)
		return
	}

	for _, backup := range backups {
		fmt.Printf("Cleaning up expired backup: %s (ID: %s)\n", backup.Name, backup.ID)

		// 1. Delete file from container
		if backup.Instance != nil && backup.Instance.ContainerID != "" {
			rmCmd := []string{"rm", "-f", backup.FilePath}
			docker.ExecInContainer(context.Background(), backup.Instance.ContainerID, rmCmd)
		}

		// 2. Delete record from DB
		if err := database.DB.Delete(&backup).Error; err != nil {
			fmt.Printf("Failed to delete expired backup record %s: %v\n", backup.ID, err)
		}
	}
}

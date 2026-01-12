package models

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Instance MySQL实例模型
type Instance struct {
	ID           uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name         string         `gorm:"size:100;not null" json:"name"`
	Type         string         `gorm:"size:50;not null" json:"type"` // standalone, master-slave, cluster
	Version      string         `gorm:"size:20;not null" json:"version"`
	Status       string         `gorm:"size:20;default:'creating'" json:"status"` // creating, running, stopped, error
	Storage      int64          `gorm:"not null" json:"storage"`                  // bytes
	ContainerID  string         `gorm:"size:100" json:"containerId"`
	Host         string         `gorm:"size:255" json:"host"`
	Port         int            `gorm:"" json:"port"`
	DatabaseName string         `gorm:"size:100" json:"databaseName"`
	Username     string         `gorm:"size:100" json:"username"`
	Password     string         `gorm:"size:255" json:"-"`
	RootPassword string         `gorm:"size:255" json:"-"` // Explicit root password storage
	GroupID      *uuid.UUID     `gorm:"type:uuid" json:"groupId"`
	Group        *Group         `gorm:"foreignKey:GroupID" json:"group,omitempty"`
	CreatorID    *uuid.UUID     `gorm:"type:uuid" json:"creatorId"`
	Creator      *User          `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	MasterID     *uuid.UUID     `gorm:"type:uuid" json:"masterId,omitempty"`     // 如果是从库，指向主库
	Master       *Instance      `gorm:"foreignKey:MasterID" json:"master,omitempty"`
	Slaves       []Instance     `gorm:"foreignKey:MasterID" json:"slaves,omitempty"`
	Config       InstanceConfig `gorm:"type:jsonb" json:"config"`
	CreatedAt    time.Time      `json:"created"`
	UpdatedAt    time.Time      `json:"-"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

// InstanceConfig 实例配置（存储为JSONB）
type InstanceConfig struct {
	CPU                  int    `json:"cpu"`
	Memory               int    `json:"memory"`
	Storage              string `json:"storage"`
	DatabaseVersion      string `json:"databaseVersion"`
	Mode                 string `json:"mode"`
	Role                 string `json:"role"`
	ReplicationStatus    string `json:"replicationStatus"`
	// 连接相关
	MaxConnections       int    `json:"maxConnections"`
	MaxUserConnections   int    `json:"maxUserConnections"`
	WaitTimeout          int    `json:"waitTimeout"`
	InteractiveTimeout   int    `json:"interactiveTimeout"`
	ConnectTimeout       int    `json:"connectTimeout"`
	// 字符集
	Charset              string `json:"charset"`
	Collation            string `json:"collation"`
	// InnoDB相关
	InnodbBufferPoolSize      string `json:"innodbBufferPoolSize"`
	InnodbLogBufferSize       string `json:"innodbLogBufferSize"`
	InnodbLogFileSize         string `json:"innodbLogFileSize"`
	InnodbFlushLogAtTrxCommit int    `json:"innodbFlushLogAtTrxCommit"`
	InnodbIOCapacity          int    `json:"innodbIOCapacity"`
	InnodbIOCapacityMax       int    `json:"innodbIOCapacityMax"`
	InnodbReadIOThreads       int    `json:"innodbReadIOThreads"`
	InnodbWriteIOThreads      int    `json:"innodbWriteIOThreads"`
	InnodbLockWaitTimeout     int    `json:"innodbLockWaitTimeout"`
	InnodbPrintAllDeadlocks   string `json:"innodbPrintAllDeadlocks"`
	// 查询缓存和日志
	QueryCacheSize       string `json:"queryCacheSize"`
	SlowQueryLog         string `json:"slowQueryLog"`
	LongQueryTime        string `json:"longQueryTime"`
	LogQueriesNotUsingIndexes string `json:"logQueriesNotUsingIndexes"`
	// 执行限制
	MaxExecutionTime     int    `json:"maxExecutionTime"`
	MaxAllowedPacket     string `json:"maxAllowedPacket"`
	GroupConcatMaxLen    int    `json:"groupConcatMaxLen"`
	// 临时表和排序
	TmpTableSize         string `json:"tmpTableSize"`
	MaxHeapTableSize     string `json:"maxHeapTableSize"`
	SortBufferSize       string `json:"sortBufferSize"`
	JoinBufferSize       string `json:"joinBufferSize"`
	ReadBufferSize       string `json:"readBufferSize"`
	ReadRndBufferSize    string `json:"readRndBufferSize"`
	// 时区和其他
	DefaultTimeZone      string `json:"defaultTimeZone"`
	SqlMode              string `json:"sqlMode"`
	LowerCaseTableNames  int    `json:"lowerCaseTableNames"`
	// 二进制日志
	BinlogFormat         string `json:"binlogFormat"`
	BinlogExpireLogs     int    `json:"binlogExpireLogs"`
	SyncBinlog           int    `json:"syncBinlog"`
	// 复制相关
	SlaveParallelWorkers int    `json:"slaveParallelWorkers"`
	SlaveParallelType    string `json:"slaveParallelType"`
}

// Scan 实现 sql.Scanner 接口
func (c *InstanceConfig) Scan(value interface{}) error {
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	return json.Unmarshal(bytes, c)
}

// Value 实现 driver.Valuer 接口
func (c InstanceConfig) Value() (driver.Value, error) {
	return json.Marshal(c)
}

// TableName 指定表名
func (Instance) TableName() string {
	return "instances"
}

// InstanceResponse 实例响应结构
type InstanceResponse struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Type     string  `json:"type"`
	Status   string  `json:"status"`
	Version  string  `json:"version"`
	Storage  string  `json:"storage"`
	Created  string  `json:"created"`
	Creator  string  `json:"creator"`
	MasterID *string `json:"masterId,omitempty"` // 如果是从库，指向主库ID
	Role     string  `json:"role,omitempty"`     // master 或 slave
}

// InstanceDetailResponse 实例详情响应结构
type InstanceDetailResponse struct {
	ID            string            `json:"id"`
	Name          string            `json:"name"`
	Status        string            `json:"status"`
	Version       string            `json:"version"`
	Storage       string            `json:"storage"`
	Type          string            `json:"type"`
	Created       string            `json:"created"`
	Connection    ConnectionInfo    `json:"connection"`
	Configuration ConfigurationInfo `json:"configuration"`
	Deployment    DeploymentInfo    `json:"deployment"`
}

// ConnectionInfo 连接信息
type ConnectionInfo struct {
	Host     string `json:"host"`
	Port     string `json:"port"`
	Database string `json:"database"`
	Username string `json:"username"`
}

// ConfigurationInfo 配置信息
type ConfigurationInfo struct {
	CPU             int    `json:"cpu"`
	Memory          int    `json:"memory"`
	Storage         string `json:"storage"`
	DatabaseVersion string `json:"databaseVersion"`
}

// DeploymentInfo 部署信息
type DeploymentInfo struct {
	Mode              string `json:"mode"`
	Role              string `json:"role"`
	ReplicationStatus string `json:"replicationStatus"`
	CreatedAt         string `json:"createdAt"`
}

// ToResponse 转换为列表响应格式
func (i *Instance) ToResponse() *InstanceResponse {
	resp := &InstanceResponse{
		ID:      i.ID.String(),
		Name:    i.Name,
		Type:    formatInstanceType(i.Type),
		Status:  i.Status,
		Version: i.Version,
		Storage: formatBytes(i.Storage),
		Created: i.CreatedAt.Format("2006-01-02 15:04:05"),
		Role:    i.Config.Role,
	}

	if i.Creator != nil {
		resp.Creator = i.Creator.Name
	}

	// 如果是从库，设置 MasterID
	if i.MasterID != nil {
		masterIDStr := i.MasterID.String()
		resp.MasterID = &masterIDStr
	}

	return resp
}

// formatInstanceType 转换实例类型为中文显示
func formatInstanceType(t string) string {
	switch t {
	case "standalone":
		return "单机"
	case "master-slave":
		return "主备"
	case "cluster":
		return "集群"
	default:
		return t
	}
}

// ToDetailResponse 转换为详情响应格式
func (i *Instance) ToDetailResponse() *InstanceDetailResponse {
	return &InstanceDetailResponse{
		ID:      i.ID.String(),
		Name:    i.Name,
		Status:  i.Status,
		Version: i.Version,
		Storage: formatBytes(i.Storage),
		Type:    formatInstanceType(i.Type),
		Created: i.CreatedAt.Format("2006-01-02 15:04:05"),
		Connection: ConnectionInfo{
			Host:     i.Host,
			Port:     fmt.Sprintf("%d", i.Port),
			Database: i.DatabaseName,
			Username: i.Username,
		},
		Configuration: ConfigurationInfo{
			CPU:             i.Config.CPU,
			Memory:          i.Config.Memory,
			Storage:         i.Config.Storage,
			DatabaseVersion: i.Config.DatabaseVersion,
		},
		Deployment: DeploymentInfo{
			Mode:              i.Config.Mode,
			Role:              i.Config.Role,
			ReplicationStatus: i.Config.ReplicationStatus,
			CreatedAt:         i.CreatedAt.Format("2006-01-02 15:04:05"),
		},
	}
}

// formatBytes 格式化字节大小
func formatBytes(bytes int64) string {
	const unit = 1024
	if bytes < unit {
		return fmt.Sprintf("%d B", bytes)
	}
	div, exp := int64(unit), 0
	for n := bytes / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%d %cB", bytes/div, "KMGTPE"[exp])
}

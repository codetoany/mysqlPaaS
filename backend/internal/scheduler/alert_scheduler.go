package scheduler

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"

	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/services"
	"github.com/dbaas/mysql-platform/pkg/docker"
	"github.com/robfig/cron/v3"

	_ "github.com/go-sql-driver/mysql"
)

// AlertScheduler 告警调度器
type AlertScheduler struct {
	alertService *services.AlertService
	cronJob      cron.EntryID
	enabled      bool
}

var GlobalAlertScheduler *AlertScheduler

// InitAlertScheduler 初始化告警调度器
func InitAlertScheduler() {
	GlobalAlertScheduler = &AlertScheduler{
		alertService: services.NewAlertService(),
		enabled:      true,
	}

	// 每分钟执行一次告警检测
	jobID, err := GlobalScheduler.cron.AddFunc("* * * * *", func() {
		if GlobalAlertScheduler.enabled {
			GlobalAlertScheduler.RunCheck()
		}
	})
	if err != nil {
		log.Printf("Failed to schedule alert check job: %v", err)
		return
	}

	GlobalAlertScheduler.cronJob = jobID

	// 每小时清理过期的静默规则
	_, err = GlobalScheduler.cron.AddFunc("0 * * * *", func() {
		if err := GlobalAlertScheduler.alertService.CleanupExpiredSilences(); err != nil {
			log.Printf("Failed to cleanup expired silences: %v", err)
		}
	})
	if err != nil {
		log.Printf("Failed to schedule silence cleanup job: %v", err)
	}

	log.Println("Alert scheduler initialized")
}

// Enable 启用告警调度器
func (s *AlertScheduler) Enable() {
	s.enabled = true
	log.Println("Alert scheduler enabled")
}

// Disable 禁用告警调度器
func (s *AlertScheduler) Disable() {
	s.enabled = false
	log.Println("Alert scheduler disabled")
}

// IsEnabled 检查是否启用
func (s *AlertScheduler) IsEnabled() bool {
	return s.enabled
}

// RunCheck 执行一次告警检测
func (s *AlertScheduler) RunCheck() {
	log.Println("Running alert check...")

	// 获取所有启用的规则
	rules, err := s.alertService.GetEnabledRules()
	if err != nil {
		log.Printf("Failed to get enabled rules: %v", err)
		return
	}

	if len(rules) == 0 {
		return
	}

	// 对每个规则进行检测
	for _, rule := range rules {
		s.checkRule(&rule)
	}
}

// checkRule 检测单个规则
func (s *AlertScheduler) checkRule(rule *models.AlertRule) {
	// 获取规则适用的实例
	instances, err := s.alertService.GetRuleInstances(rule)
	if err != nil {
		log.Printf("Failed to get instances for rule %s: %v", rule.Name, err)
		return
	}

	for _, instance := range instances {
		s.checkRuleForInstance(rule, &instance)
	}
}

// checkRuleForInstance 检测单个实例的规则
func (s *AlertScheduler) checkRuleForInstance(rule *models.AlertRule, instance *models.Instance) {
	// 获取指标值
	value, err := s.getMetricValue(instance, rule.Metric)
	if err != nil {
		log.Printf("Failed to get metric %s for instance %s: %v", rule.Metric, instance.Name, err)
		return
	}

	// 评估规则
	triggered := s.alertService.EvaluateRule(rule, value)

	// 检查是否已有未恢复的告警
	hasFiring := s.alertService.HasFiringAlert(rule.ID, instance.ID)

	if triggered && !hasFiring {
		// 触发新告警
		_, err := s.alertService.CreateAlertEvent(rule, instance, value)
		if err != nil {
			log.Printf("Failed to create alert event: %v", err)
		} else {
			log.Printf("Alert triggered: %s for instance %s (value: %.2f, threshold: %.2f)",
				rule.Name, instance.Name, value, rule.Threshold)
		}
	} else if !triggered && hasFiring {
		// 恢复告警
		err := s.alertService.ResolveAlertsByRuleAndInstance(rule.ID, instance.ID)
		if err != nil {
			log.Printf("Failed to resolve alerts: %v", err)
		} else {
			log.Printf("Alert resolved: %s for instance %s (value: %.2f)",
				rule.Name, instance.Name, value)
		}
	}
}

// getMetricValue 获取实例的指标值
func (s *AlertScheduler) getMetricValue(instance *models.Instance, metric string) (float64, error) {
	switch metric {
	case "cpu":
		return s.getCPUUsage(instance)
	case "memory":
		return s.getMemoryUsage(instance)
	case "disk":
		return s.getDiskUsage(instance)
	case "connections":
		return s.getConnectionCount(instance)
	case "replication_lag":
		return s.getReplicationLag(instance)
	case "slow_queries":
		return s.getSlowQueryCount(instance)
	default:
		return 0, fmt.Errorf("unknown metric: %s", metric)
	}
}


// getCPUUsage 获取CPU使用率
func (s *AlertScheduler) getCPUUsage(instance *models.Instance) (float64, error) {
	if instance.ContainerID == "" {
		return 0, fmt.Errorf("container ID not found")
	}

	// 使用docker stats获取CPU使用率
	cmd := []string{"sh", "-c", `
		cat /sys/fs/cgroup/cpu/cpuacct.usage 2>/dev/null || cat /sys/fs/cgroup/cpuacct/cpuacct.usage 2>/dev/null || echo "0"
	`}

	output, err := docker.ExecInContainer(context.Background(), instance.ContainerID, cmd)
	if err != nil {
		// 如果无法获取，返回模拟值
		return 0, nil
	}

	var usage float64
	fmt.Sscanf(string(output), "%f", &usage)
	
	// 转换为百分比（简化处理）
	return usage / 1e9 * 100, nil
}

// getMemoryUsage 获取内存使用率
func (s *AlertScheduler) getMemoryUsage(instance *models.Instance) (float64, error) {
	if instance.ContainerID == "" {
		return 0, fmt.Errorf("container ID not found")
	}

	// 使用docker stats获取内存使用率
	cmd := []string{"sh", "-c", `
		used=$(cat /sys/fs/cgroup/memory/memory.usage_in_bytes 2>/dev/null || cat /sys/fs/cgroup/memory.current 2>/dev/null || echo "0")
		limit=$(cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || cat /sys/fs/cgroup/memory.max 2>/dev/null || echo "1")
		if [ "$limit" = "max" ]; then limit=1; fi
		echo "scale=2; $used * 100 / $limit" | bc 2>/dev/null || echo "0"
	`}

	output, err := docker.ExecInContainer(context.Background(), instance.ContainerID, cmd)
	if err != nil {
		return 0, nil
	}

	var usage float64
	fmt.Sscanf(string(output), "%f", &usage)
	return usage, nil
}

// getDiskUsage 获取磁盘使用率
func (s *AlertScheduler) getDiskUsage(instance *models.Instance) (float64, error) {
	if instance.ContainerID == "" {
		return 0, fmt.Errorf("container ID not found")
	}

	cmd := []string{"sh", "-c", `df /var/lib/mysql 2>/dev/null | tail -1 | awk '{print $5}' | tr -d '%'`}

	output, err := docker.ExecInContainer(context.Background(), instance.ContainerID, cmd)
	if err != nil {
		return 0, nil
	}

	var usage float64
	fmt.Sscanf(string(output), "%f", &usage)
	return usage, nil
}

// getConnectionCount 获取连接数
func (s *AlertScheduler) getConnectionCount(instance *models.Instance) (float64, error) {
	db, err := s.connectToInstance(instance)
	if err != nil {
		return 0, err
	}
	defer db.Close()

	var count int
	err = db.QueryRow("SELECT COUNT(*) FROM information_schema.processlist").Scan(&count)
	if err != nil {
		return 0, err
	}

	return float64(count), nil
}

// getReplicationLag 获取复制延迟
func (s *AlertScheduler) getReplicationLag(instance *models.Instance) (float64, error) {
	db, err := s.connectToInstance(instance)
	if err != nil {
		return 0, err
	}
	defer db.Close()

	// 查询从库状态
	rows, err := db.Query("SHOW SLAVE STATUS")
	if err != nil {
		return 0, nil // 可能不是从库
	}
	defer rows.Close()

	if !rows.Next() {
		return 0, nil // 不是从库
	}

	// 获取列名
	columns, err := rows.Columns()
	if err != nil {
		return 0, err
	}

	// 创建值切片
	values := make([]interface{}, len(columns))
	valuePtrs := make([]interface{}, len(columns))
	for i := range values {
		valuePtrs[i] = &values[i]
	}

	if err := rows.Scan(valuePtrs...); err != nil {
		return 0, err
	}

	// 查找 Seconds_Behind_Master 列
	for i, col := range columns {
		if col == "Seconds_Behind_Master" {
			if values[i] == nil {
				return 0, nil
			}
			switch v := values[i].(type) {
			case int64:
				return float64(v), nil
			case []byte:
				var lag float64
				fmt.Sscanf(string(v), "%f", &lag)
				return lag, nil
			}
		}
	}

	return 0, nil
}

// getSlowQueryCount 获取慢查询数量
func (s *AlertScheduler) getSlowQueryCount(instance *models.Instance) (float64, error) {
	db, err := s.connectToInstance(instance)
	if err != nil {
		return 0, err
	}
	defer db.Close()

	// 获取今天的慢查询数量
	var count int
	err = db.QueryRow(`
		SELECT COUNT(*) 
		FROM performance_schema.events_statements_summary_by_digest 
		WHERE AVG_TIMER_WAIT > 1000000000 
		AND LAST_SEEN >= CURDATE()
	`).Scan(&count)
	if err != nil {
		// performance_schema可能未启用
		return 0, nil
	}

	return float64(count), nil
}

// connectToInstance 连接到MySQL实例
func (s *AlertScheduler) connectToInstance(instance *models.Instance) (*sql.DB, error) {
	if instance.ContainerID == "" {
		return nil, fmt.Errorf("container ID not found")
	}

	// 获取容器IP
	containerIP := instance.ContainerID[:12]

	dsn := fmt.Sprintf("root:%s@tcp(%s:3306)/?timeout=5s",
		instance.RootPassword, containerIP)

	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}

	db.SetConnMaxLifetime(10 * time.Second)
	db.SetMaxOpenConns(1)

	// 测试连接
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, err
	}

	return db, nil
}

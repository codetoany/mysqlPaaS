package scheduler

import (
	"log"
	"sync"
	"time"

	"github.com/dbaas/mysql-platform/internal/services"
)

// ReplicationScheduler 复制状态检查调度器
type ReplicationScheduler struct {
	replicationService *services.ReplicationService
	interval           time.Duration
	stopChan           chan struct{}
	running            bool
	mu                 sync.Mutex
}

var GlobalReplicationScheduler *ReplicationScheduler

// InitReplicationScheduler 初始化复制状态调度器
func InitReplicationScheduler() {
	GlobalReplicationScheduler = &ReplicationScheduler{
		replicationService: services.NewReplicationService(),
		interval:           30 * time.Second, // 每30秒检查一次
		stopChan:           make(chan struct{}),
		running:            false,
	}
}

// Start 启动复制状态检查调度器
func (s *ReplicationScheduler) Start() {
	s.mu.Lock()
	if s.running {
		s.mu.Unlock()
		return
	}
	s.running = true
	s.mu.Unlock()

	log.Println("Replication status scheduler started")

	go func() {
		ticker := time.NewTicker(s.interval)
		defer ticker.Stop()

		// 立即执行一次检查
		s.runCheck()

		for {
			select {
			case <-ticker.C:
				s.runCheck()
			case <-s.stopChan:
				log.Println("Replication status scheduler stopped")
				return
			}
		}
	}()
}

// Stop 停止调度器
func (s *ReplicationScheduler) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.running {
		return
	}

	close(s.stopChan)
	s.running = false
}

// runCheck 执行一次复制状态检查
func (s *ReplicationScheduler) runCheck() {
	log.Println("Running replication status check...")

	err := s.replicationService.CheckAllReplicationStatus()
	if err != nil {
		log.Printf("Replication status check failed: %v", err)
	}
}

// SetInterval 设置检查间隔
func (s *ReplicationScheduler) SetInterval(interval time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.interval = interval
}

// IsRunning 检查调度器是否运行中
func (s *ReplicationScheduler) IsRunning() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running
}

package scheduler

import (
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/internal/services"
	"github.com/robfig/cron/v3"
)

// Scheduler manages scheduled tasks
type Scheduler struct {
	cron *cron.Cron
	jobs map[string]cron.EntryID
	mu   sync.Mutex
}

var GlobalScheduler *Scheduler

// Init initializes the global scheduler
func Init() {
	GlobalScheduler = &Scheduler{
		cron: cron.New(),
		jobs: make(map[string]cron.EntryID),
	}
	// Schedule system jobs
	// Daily cleanup at 02:00 AM
	_, err := GlobalScheduler.cron.AddFunc("0 2 * * *", func() {
		log.Println("Running daily backup cleanup...")
		services.CleanupExpiredBackups()
	})
	if err != nil {
		log.Printf("Failed to schedule cleanup job: %v", err)
	}

	GlobalScheduler.Start()
	GlobalScheduler.LoadPolicies()
}

// Start starts the scheduler
func (s *Scheduler) Start() {
	s.cron.Start()
	log.Println("Backup scheduler started")
}

// Stop stops the scheduler
func (s *Scheduler) Stop() {
	s.cron.Stop()
	log.Println("Backup scheduler stopped")
}

// LoadPolicies loads all enabled backup policies from DB and schedules them
func (s *Scheduler) LoadPolicies() {
	var policies []models.BackupPolicy
	if err := database.DB.Where("enabled = ?", true).Find(&policies).Error; err != nil {
		log.Printf("Failed to load backup policies: %v", err)
		return
	}

	for _, policy := range policies {
		s.AddPolicy(policy)
	}
	log.Printf("Loaded %d backup policies", len(policies))
}

// AddPolicy adds a policy to the scheduler
func (s *Scheduler) AddPolicy(policy models.BackupPolicy) {
	s.mu.Lock()
	defer s.mu.Unlock()

	// If already exists, remove first (update case)
	if _, exists := s.jobs[policy.ID.String()]; exists {
		s.RemovePolicyInternal(policy.ID.String())
	}

	if !policy.Enabled {
		return
	}

	jobID, err := s.cron.AddFunc(policy.Schedule, func() {
		log.Printf("Executing scheduled backup for policy: %s (Instance: %s)", policy.Name, policy.InstanceID)

		// Create backup
		params := services.CreateBackupParams{
			InstanceID: policy.InstanceID,
			Name:       fmt.Sprintf("%s_auto", policy.Name),
			Type:       policy.Type,
			Retention:  policy.RetentionDays,
			CreatorID:  policy.CreatorID,
		}

		backup, err := services.PerformBackup(params)
		if err != nil {
			log.Printf("Failed to perform scheduled backup: %v", err)

			// Update policy LastRun/NextRun even if failed? NextRun is handled by cron logic but we store it in DB for display.
			// Ideally we update it here.
		} else {
			log.Printf("Scheduled backup created: %s", backup.Name)
		}

		// Update policy LastRun
		now := time.Now()
		database.DB.Model(&models.BackupPolicy{}).Where("id = ?", policy.ID).Updates(map[string]interface{}{
			"last_run": now,
		})
	})

	if err != nil {
		log.Printf("Failed to schedule policy %s: %v", policy.Name, err)
		return
	}

	s.jobs[policy.ID.String()] = jobID

	// Update NextRun in DB for display purposes (approximation)
	// Cron library doesn't easily expose Next run for a standard Entry without looking it up.
	entry := s.cron.Entry(jobID)
	database.DB.Model(&models.BackupPolicy{}).Where("id = ?", policy.ID).Updates(map[string]interface{}{
		"next_run": entry.Next,
	})
}

// RemovePolicy removes a policy from the scheduler
func (s *Scheduler) RemovePolicy(policyID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.RemovePolicyInternal(policyID)
}

func (s *Scheduler) RemovePolicyInternal(policyID string) {
	if entryID, exists := s.jobs[policyID]; exists {
		s.cron.Remove(entryID)
		delete(s.jobs, policyID)
	}
}

// UpdatePolicy updates a policy in the scheduler
func (s *Scheduler) UpdatePolicy(policy models.BackupPolicy) {
	s.AddPolicy(policy)
}

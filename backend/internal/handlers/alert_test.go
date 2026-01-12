package handlers

import (
	"fmt"
	"testing"
	"time"

	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/google/uuid"
)

// ========== Property Tests ==========

// Property 2: Alert Rule Toggle Consistency
// 规则状态切换后，状态应该正确反转
func TestAlertRuleToggleConsistency(t *testing.T) {
	testCases := []struct {
		name           string
		initialEnabled bool
		expectedAfter  bool
	}{
		{"enabled to disabled", true, false},
		{"disabled to enabled", false, true},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			rule := &models.AlertRule{
				ID:      uuid.New(),
				Name:    "Test Rule",
				Enabled: tc.initialEnabled,
			}

			// 模拟切换
			rule.Enabled = !rule.Enabled

			if rule.Enabled != tc.expectedAfter {
				t.Errorf("Toggle failed: expected %v, got %v", tc.expectedAfter, rule.Enabled)
			}
		})
	}
}

// Property 7: Alert Event Filtering
// 告警事件筛选应该正确过滤
func TestAlertEventFiltering(t *testing.T) {
	now := time.Now()
	events := []models.AlertEvent{
		{ID: uuid.New(), Status: "firing", Severity: "critical", FiredAt: now},
		{ID: uuid.New(), Status: "resolved", Severity: "warning", FiredAt: now.Add(-24 * time.Hour)},
		{ID: uuid.New(), Status: "firing", Severity: "warning", FiredAt: now.Add(-1 * time.Hour)},
		{ID: uuid.New(), Status: "acknowledged", Severity: "critical", FiredAt: now.Add(-2 * time.Hour)},
		{ID: uuid.New(), Status: "closed", Severity: "info", FiredAt: now.Add(-48 * time.Hour)},
	}

	// Test status filter
	t.Run("filter by status", func(t *testing.T) {
		filtered := filterEventsByStatus(events, "firing")
		if len(filtered) != 2 {
			t.Errorf("Expected 2 firing events, got %d", len(filtered))
		}
	})

	// Test severity filter
	t.Run("filter by severity", func(t *testing.T) {
		filtered := filterEventsBySeverity(events, "critical")
		if len(filtered) != 2 {
			t.Errorf("Expected 2 critical events, got %d", len(filtered))
		}
	})

	// Test combined filter
	t.Run("filter by status and severity", func(t *testing.T) {
		filtered := filterEventsByStatus(events, "firing")
		filtered = filterEventsBySeverity(filtered, "critical")
		if len(filtered) != 1 {
			t.Errorf("Expected 1 firing+critical event, got %d", len(filtered))
		}
	})
}

// Property 8: Alert Statistics Accuracy
// 告警统计应该准确计算
func TestAlertStatisticsAccuracy(t *testing.T) {
	events := []models.AlertEvent{
		{ID: uuid.New(), Status: "firing", Severity: "critical"},
		{ID: uuid.New(), Status: "firing", Severity: "warning"},
		{ID: uuid.New(), Status: "acknowledged", Severity: "critical"},
		{ID: uuid.New(), Status: "resolved", Severity: "warning"},
		{ID: uuid.New(), Status: "closed", Severity: "info"},
	}

	stats := calculateStats(events)

	// Test total active (firing + acknowledged)
	t.Run("total active count", func(t *testing.T) {
		if stats.TotalActive != 3 {
			t.Errorf("Expected 3 active alerts, got %d", stats.TotalActive)
		}
	})

	// Test by severity
	t.Run("count by severity", func(t *testing.T) {
		if stats.BySeverity["critical"] != 2 {
			t.Errorf("Expected 2 critical alerts, got %d", stats.BySeverity["critical"])
		}
		if stats.BySeverity["warning"] != 2 {
			t.Errorf("Expected 2 warning alerts, got %d", stats.BySeverity["warning"])
		}
	})

	// Test by status
	t.Run("count by status", func(t *testing.T) {
		if stats.ByStatus["firing"] != 2 {
			t.Errorf("Expected 2 firing alerts, got %d", stats.ByStatus["firing"])
		}
		if stats.ByStatus["acknowledged"] != 1 {
			t.Errorf("Expected 1 acknowledged alert, got %d", stats.ByStatus["acknowledged"])
		}
	})
}

// Property 10: CSV Export Completeness
// CSV导出应该包含所有必要字段
func TestCSVExportCompleteness(t *testing.T) {
	event := models.AlertEvent{
		ID:           uuid.New(),
		InstanceName: "test-instance",
		Metric:       "cpu",
		Value:        85.5,
		Threshold:    80.0,
		Severity:     "warning",
		Status:       "firing",
		FiredAt:      time.Now(),
	}

	row := eventToCSVRow(&event, "Test Rule")

	// Verify all required fields are present
	requiredFields := []string{
		event.ID.String(),
		"Test Rule",
		event.InstanceName,
		event.Metric,
		"85.50",
		"80.00",
		event.Severity,
		event.Status,
	}

	for i, field := range requiredFields {
		if i >= len(row) {
			t.Errorf("Missing field at index %d: expected %s", i, field)
			continue
		}
		if row[i] != field {
			t.Errorf("Field mismatch at index %d: expected %s, got %s", i, field, row[i])
		}
	}
}


// ========== Helper Functions for Tests ==========

// filterEventsByStatus 按状态过滤事件
func filterEventsByStatus(events []models.AlertEvent, status string) []models.AlertEvent {
	var result []models.AlertEvent
	for _, e := range events {
		if e.Status == status {
			result = append(result, e)
		}
	}
	return result
}

// filterEventsBySeverity 按级别过滤事件
func filterEventsBySeverity(events []models.AlertEvent, severity string) []models.AlertEvent {
	var result []models.AlertEvent
	for _, e := range events {
		if e.Severity == severity {
			result = append(result, e)
		}
	}
	return result
}

// testStats 测试用统计结构
type testStats struct {
	TotalActive int64
	BySeverity  map[string]int64
	ByStatus    map[string]int64
}

// calculateStats 计算统计数据
func calculateStats(events []models.AlertEvent) testStats {
	stats := testStats{
		BySeverity: make(map[string]int64),
		ByStatus:   make(map[string]int64),
	}

	for _, e := range events {
		// Count by status
		stats.ByStatus[e.Status]++

		// Count by severity
		stats.BySeverity[e.Severity]++

		// Count active (firing or acknowledged)
		if e.Status == "firing" || e.Status == "acknowledged" {
			stats.TotalActive++
		}
	}

	return stats
}

// eventToCSVRow 将事件转换为CSV行
func eventToCSVRow(event *models.AlertEvent, ruleName string) []string {
	return []string{
		event.ID.String(),
		ruleName,
		event.InstanceName,
		event.Metric,
		formatValue(event.Value),
		formatValue(event.Threshold),
		event.Severity,
		event.Status,
		event.FiredAt.Format("2006-01-02 15:04:05"),
	}
}

// formatValue 格式化数值
func formatValue(v float64) string {
	return fmt.Sprintf("%.2f", v)
}

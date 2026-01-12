package models

import (
	"testing"
	"testing/quick"
)

// **Feature: standalone-to-master-slave, Property 4: Slave Name Generation**
// *For any* master instance with name N, the auto-generated slave name SHALL be "{N}-slave".
// **Validates: Requirements 2.3**
func TestGenerateSlaveName_Property(t *testing.T) {
	f := func(masterName string) bool {
		if masterName == "" {
			return true // 跳过空字符串
		}
		expected := masterName + "-slave"
		actual := GenerateSlaveName(masterName)
		return actual == expected
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Errorf("Property test failed: %v", err)
	}
}

// **Feature: standalone-to-master-slave, Property 8: Progress Calculation**
// *For any* upgrade task with N total steps and M completed steps, the progress percentage SHALL equal (M / N) * 100.
// **Validates: Requirements 4.2**
func TestUpgradeTask_CalculateProgress_Property(t *testing.T) {
	f := func(currentStep, totalSteps uint8) bool {
		// 限制范围避免溢出
		current := int(currentStep % 100)
		total := int(totalSteps%100) + 1 // 确保 total > 0

		task := &UpgradeTask{
			CurrentStep: current,
			TotalSteps:  total,
		}

		progress := task.CalculateProgress()
		expected := (current * 100) / total

		return progress == expected
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Errorf("Property test failed: %v", err)
	}
}

// TestUpgradeTask_CalculateProgress_ZeroSteps 测试零步骤边界情况
func TestUpgradeTask_CalculateProgress_ZeroSteps(t *testing.T) {
	task := &UpgradeTask{
		CurrentStep: 0,
		TotalSteps:  0,
	}

	progress := task.CalculateProgress()
	if progress != 0 {
		t.Errorf("Expected 0 progress for zero total steps, got %d", progress)
	}
}

// TestGenerateSlaveName_Examples 测试从库名称生成的具体示例
func TestGenerateSlaveName_Examples(t *testing.T) {
	tests := []struct {
		masterName string
		expected   string
	}{
		{"mysql-prod", "mysql-prod-slave"},
		{"db1", "db1-slave"},
		{"test-instance", "test-instance-slave"},
	}

	for _, tt := range tests {
		t.Run(tt.masterName, func(t *testing.T) {
			actual := GenerateSlaveName(tt.masterName)
			if actual != tt.expected {
				t.Errorf("GenerateSlaveName(%q) = %q, want %q", tt.masterName, actual, tt.expected)
			}
		})
	}
}

// **Feature: standalone-to-master-slave, Property 11: Replication Status Derivation**
// *For any* slave instance, the replication status SHALL be "normal" if both IO and SQL threads are running with lag < threshold,
// "lagging" if threads are running but lag >= threshold, and "broken" if either thread is not running.
// **Validates: Requirements 5.3, 5.4, 6.2**
func TestReplicationStatus_GetStatusType_Property(t *testing.T) {
	lagThreshold := 30 // 30秒阈值

	// 测试 broken 状态：IO 线程未运行
	t.Run("broken when IO not running", func(t *testing.T) {
		f := func(sqlRunning bool, lag uint16) bool {
			lagInt := int(lag)
			status := &ReplicationStatus{
				SlaveIORunning:      false,
				SlaveSQLRunning:     sqlRunning,
				SecondsBehindMaster: &lagInt,
			}
			return status.GetStatusType(lagThreshold) == ReplicationStatusBroken
		}
		if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
			t.Errorf("Property test failed: %v", err)
		}
	})

	// 测试 broken 状态：SQL 线程未运行
	t.Run("broken when SQL not running", func(t *testing.T) {
		f := func(ioRunning bool, lag uint16) bool {
			lagInt := int(lag)
			status := &ReplicationStatus{
				SlaveIORunning:      ioRunning,
				SlaveSQLRunning:     false,
				SecondsBehindMaster: &lagInt,
			}
			return status.GetStatusType(lagThreshold) == ReplicationStatusBroken
		}
		if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
			t.Errorf("Property test failed: %v", err)
		}
	})

	// 测试 lagging 状态：两个线程都运行但延迟超过阈值
	t.Run("lagging when lag >= threshold", func(t *testing.T) {
		f := func(extraLag uint16) bool {
			lag := lagThreshold + int(extraLag)
			status := &ReplicationStatus{
				SlaveIORunning:      true,
				SlaveSQLRunning:     true,
				SecondsBehindMaster: &lag,
			}
			return status.GetStatusType(lagThreshold) == ReplicationStatusLagging
		}
		if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
			t.Errorf("Property test failed: %v", err)
		}
	})

	// 测试 normal 状态：两个线程都运行且延迟小于阈值
	t.Run("normal when lag < threshold", func(t *testing.T) {
		f := func(lag uint8) bool {
			lagInt := int(lag) % lagThreshold // 确保 < threshold
			status := &ReplicationStatus{
				SlaveIORunning:      true,
				SlaveSQLRunning:     true,
				SecondsBehindMaster: &lagInt,
			}
			return status.GetStatusType(lagThreshold) == ReplicationStatusNormal
		}
		if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
			t.Errorf("Property test failed: %v", err)
		}
	})

	// 测试 normal 状态：延迟为 nil
	t.Run("normal when lag is nil", func(t *testing.T) {
		status := &ReplicationStatus{
			SlaveIORunning:      true,
			SlaveSQLRunning:     true,
			SecondsBehindMaster: nil,
		}
		if status.GetStatusType(lagThreshold) != ReplicationStatusNormal {
			t.Error("Expected normal status when lag is nil")
		}
	})
}

// TestUpgradeConfig_ScanValue 测试 UpgradeConfig 的序列化和反序列化
func TestUpgradeConfig_ScanValue(t *testing.T) {
	original := UpgradeConfig{
		SlaveCPU:      2,
		SlaveMemory:   4096,
		SlaveStorage:  10737418240,
		SlaveReadOnly: true,
		SlaveName:     "test-slave",
	}

	// 测试 Value
	value, err := original.Value()
	if err != nil {
		t.Fatalf("Value() error: %v", err)
	}

	// 测试 Scan
	var scanned UpgradeConfig
	err = scanned.Scan(value)
	if err != nil {
		t.Fatalf("Scan() error: %v", err)
	}

	// 验证
	if scanned.SlaveCPU != original.SlaveCPU ||
		scanned.SlaveMemory != original.SlaveMemory ||
		scanned.SlaveStorage != original.SlaveStorage ||
		scanned.SlaveReadOnly != original.SlaveReadOnly ||
		scanned.SlaveName != original.SlaveName {
		t.Errorf("Scan/Value round trip failed: got %+v, want %+v", scanned, original)
	}
}

// TestUpgradeConfig_ScanNil 测试 nil 值的处理
func TestUpgradeConfig_ScanNil(t *testing.T) {
	var config UpgradeConfig
	err := config.Scan(nil)
	if err != nil {
		t.Errorf("Scan(nil) should not return error, got: %v", err)
	}
}

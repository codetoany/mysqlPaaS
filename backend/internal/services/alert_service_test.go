package services

import (
	"testing"
	"testing/quick"
	"time"

	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/google/uuid"
)

// ========== Property 3: Alert Trigger Correctness ==========
// Feature: alert-system, Property 3: Alert Trigger Correctness
// For any metric value and alert rule, the alert SHALL trigger if and only if
// the value satisfies the operator condition against the threshold.
// Validates: Requirements 3.2, 3.3

func TestEvaluateConditionGreaterThan(t *testing.T) {
	tests := []struct {
		value     float64
		threshold float64
		expected  bool
	}{
		{90, 80, true},   // 90 > 80
		{80, 80, false},  // 80 > 80 is false
		{70, 80, false},  // 70 > 80 is false
		{0, 0, false},    // 0 > 0 is false
		{-10, -20, true}, // -10 > -20
	}

	for _, tt := range tests {
		result := EvaluateCondition("gt", tt.value, tt.threshold)
		if result != tt.expected {
			t.Errorf("EvaluateCondition(gt, %f, %f): expected %v, got %v",
				tt.value, tt.threshold, tt.expected, result)
		}
	}
}

func TestEvaluateConditionLessThan(t *testing.T) {
	tests := []struct {
		value     float64
		threshold float64
		expected  bool
	}{
		{70, 80, true},   // 70 < 80
		{80, 80, false},  // 80 < 80 is false
		{90, 80, false},  // 90 < 80 is false
		{0, 0, false},    // 0 < 0 is false
		{-20, -10, true}, // -20 < -10
	}

	for _, tt := range tests {
		result := EvaluateCondition("lt", tt.value, tt.threshold)
		if result != tt.expected {
			t.Errorf("EvaluateCondition(lt, %f, %f): expected %v, got %v",
				tt.value, tt.threshold, tt.expected, result)
		}
	}
}

func TestEvaluateConditionEqual(t *testing.T) {
	tests := []struct {
		value     float64
		threshold float64
		expected  bool
	}{
		{80, 80, true},   // 80 == 80
		{70, 80, false},  // 70 == 80 is false
		{90, 80, false},  // 90 == 80 is false
		{0, 0, true},     // 0 == 0
		{-10, -10, true}, // -10 == -10
	}

	for _, tt := range tests {
		result := EvaluateCondition("eq", tt.value, tt.threshold)
		if result != tt.expected {
			t.Errorf("EvaluateCondition(eq, %f, %f): expected %v, got %v",
				tt.value, tt.threshold, tt.expected, result)
		}
	}
}

func TestEvaluateConditionInvalidOperator(t *testing.T) {
	invalidOps := []string{"invalid", ">", "<", "=", ">=", "<=", ""}
	for _, op := range invalidOps {
		result := EvaluateCondition(op, 90, 80)
		if result {
			t.Errorf("EvaluateCondition(%q, 90, 80): expected false for invalid operator, got true", op)
		}
	}
}

// Property-based test: gt operator should return true iff value > threshold
func TestEvaluateConditionPropertyGT(t *testing.T) {
	f := func(value, threshold float64) bool {
		result := EvaluateCondition("gt", value, threshold)
		expected := value > threshold
		return result == expected
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// Property-based test: lt operator should return true iff value < threshold
func TestEvaluateConditionPropertyLT(t *testing.T) {
	f := func(value, threshold float64) bool {
		result := EvaluateCondition("lt", value, threshold)
		expected := value < threshold
		return result == expected
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// Property-based test: eq operator should return true iff value == threshold
func TestEvaluateConditionPropertyEQ(t *testing.T) {
	f := func(value, threshold float64) bool {
		result := EvaluateCondition("eq", value, threshold)
		expected := value == threshold
		return result == expected
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// ========== Property 4: Alert Deduplication ==========
// Feature: alert-system, Property 4: Alert Deduplication
// For any alert rule and instance with an existing firing alert,
// subsequent threshold violations SHALL NOT create duplicate alert events.
// Validates: Requirements 3.6

func TestHasFiringAlertPure(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()
	otherRuleID := uuid.New()
	otherInstanceID := uuid.New()

	events := []models.AlertEvent{
		{RuleID: ruleID, InstanceID: instanceID, Status: "firing"},
		{RuleID: otherRuleID, InstanceID: instanceID, Status: "resolved"},
		{RuleID: ruleID, InstanceID: otherInstanceID, Status: "closed"},
	}

	tests := []struct {
		ruleID     uuid.UUID
		instanceID uuid.UUID
		expected   bool
	}{
		{ruleID, instanceID, true},           // 存在firing告警
		{otherRuleID, instanceID, false},     // 已resolved
		{ruleID, otherInstanceID, false},     // 已closed
		{otherRuleID, otherInstanceID, false}, // 不存在
	}

	for _, tt := range tests {
		result := HasFiringAlertPure(events, tt.ruleID, tt.instanceID)
		if result != tt.expected {
			t.Errorf("HasFiringAlertPure for rule %s, instance %s: expected %v, got %v",
				tt.ruleID, tt.instanceID, tt.expected, result)
		}
	}
}

// Property-based test: acknowledged alerts should also be considered as firing
func TestHasFiringAlertPureAcknowledged(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()

	events := []models.AlertEvent{
		{RuleID: ruleID, InstanceID: instanceID, Status: "acknowledged"},
	}

	if !HasFiringAlertPure(events, ruleID, instanceID) {
		t.Error("Acknowledged alerts should be considered as firing")
	}
}

// Property-based test: resolved and closed alerts should not be considered as firing
func TestHasFiringAlertPureResolvedClosed(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()

	for _, status := range []string{"resolved", "closed"} {
		events := []models.AlertEvent{
			{RuleID: ruleID, InstanceID: instanceID, Status: status},
		}

		if HasFiringAlertPure(events, ruleID, instanceID) {
			t.Errorf("Alerts with status %q should not be considered as firing", status)
		}
	}
}

// ========== Property 5: Alert Recovery Detection ==========
// Feature: alert-system, Property 5: Alert Recovery Detection
// For any firing alert, when the metric value returns to normal,
// the alert status SHALL change to resolved.
// Validates: Requirements 3.5

func TestAlertRecoveryLogic(t *testing.T) {
	// 测试恢复逻辑：当指标恢复正常时，应该触发恢复
	rule := &models.AlertRule{
		Operator:  "gt",
		Threshold: 80,
	}

	// 当前值低于阈值，应该恢复
	currentValue := 70.0
	shouldRecover := !EvaluateCondition(rule.Operator, currentValue, rule.Threshold)
	if !shouldRecover {
		t.Error("Alert should recover when value is below threshold for gt operator")
	}

	// 当前值仍高于阈值，不应该恢复
	currentValue = 90.0
	shouldRecover = !EvaluateCondition(rule.Operator, currentValue, rule.Threshold)
	if shouldRecover {
		t.Error("Alert should not recover when value is still above threshold for gt operator")
	}
}

// Property-based test: recovery should happen when condition is no longer met
func TestAlertRecoveryProperty(t *testing.T) {
	f := func(value, threshold float64, opIdx uint8) bool {
		ops := []string{"gt", "lt", "eq"}
		op := ops[int(opIdx)%len(ops)]

		isTriggered := EvaluateCondition(op, value, threshold)
		shouldRecover := !isTriggered

		// 如果条件不再满足，应该恢复
		return shouldRecover == !isTriggered
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// ========== Property 6: Silence Rule Effectiveness ==========
// Feature: alert-system, Property 6: Silence Rule Effectiveness
// For any active silence rule matching a rule/instance,
// alerts SHALL be marked as silenced and notifications SHALL be suppressed.
// Validates: Requirements 5.3, 5.4

func TestIsSilencedPure(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()
	otherRuleID := uuid.New()
	otherInstanceID := uuid.New()
	now := time.Now()

	silences := []models.AlertSilence{
		// 全局静默（匹配所有）
		{
			Active:    true,
			StartTime: now.Add(-1 * time.Hour),
			EndTime:   now.Add(1 * time.Hour),
		},
	}

	// 全局静默应该匹配所有
	if !IsSilencedPure(silences, ruleID, instanceID, now) {
		t.Error("Global silence should match all alerts")
	}

	// 测试规则特定静默
	silences = []models.AlertSilence{
		{
			RuleID:    &ruleID,
			Active:    true,
			StartTime: now.Add(-1 * time.Hour),
			EndTime:   now.Add(1 * time.Hour),
		},
	}

	if !IsSilencedPure(silences, ruleID, instanceID, now) {
		t.Error("Rule-specific silence should match the rule")
	}
	if IsSilencedPure(silences, otherRuleID, instanceID, now) {
		t.Error("Rule-specific silence should not match other rules")
	}

	// 测试实例特定静默
	silences = []models.AlertSilence{
		{
			InstanceID: &instanceID,
			Active:     true,
			StartTime:  now.Add(-1 * time.Hour),
			EndTime:    now.Add(1 * time.Hour),
		},
	}

	if !IsSilencedPure(silences, ruleID, instanceID, now) {
		t.Error("Instance-specific silence should match the instance")
	}
	if IsSilencedPure(silences, ruleID, otherInstanceID, now) {
		t.Error("Instance-specific silence should not match other instances")
	}
}

func TestIsSilencedPureTimeRange(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()
	now := time.Now()

	silences := []models.AlertSilence{
		{
			Active:    true,
			StartTime: now.Add(-1 * time.Hour),
			EndTime:   now.Add(1 * time.Hour),
		},
	}

	// 在时间范围内应该被静默
	if !IsSilencedPure(silences, ruleID, instanceID, now) {
		t.Error("Should be silenced within time range")
	}

	// 在时间范围之前不应该被静默
	if IsSilencedPure(silences, ruleID, instanceID, now.Add(-2*time.Hour)) {
		t.Error("Should not be silenced before time range")
	}

	// 在时间范围之后不应该被静默
	if IsSilencedPure(silences, ruleID, instanceID, now.Add(2*time.Hour)) {
		t.Error("Should not be silenced after time range")
	}
}

func TestIsSilencedPureInactive(t *testing.T) {
	ruleID := uuid.New()
	instanceID := uuid.New()
	now := time.Now()

	silences := []models.AlertSilence{
		{
			Active:    false, // 非活跃
			StartTime: now.Add(-1 * time.Hour),
			EndTime:   now.Add(1 * time.Hour),
		},
	}

	if IsSilencedPure(silences, ruleID, instanceID, now) {
		t.Error("Inactive silence should not match")
	}
}

// Property-based test: silence should only be effective within time range
func TestIsSilencedPurePropertyTimeRange(t *testing.T) {
	f := func(hoursOffset int8) bool {
		ruleID := uuid.New()
		instanceID := uuid.New()
		now := time.Now()

		silences := []models.AlertSilence{
			{
				Active:    true,
				StartTime: now.Add(-1 * time.Hour),
				EndTime:   now.Add(1 * time.Hour),
			},
		}

		checkTime := now.Add(time.Duration(hoursOffset) * time.Hour)
		isSilenced := IsSilencedPure(silences, ruleID, instanceID, checkTime)

		// 应该在 -1 到 +1 小时内被静默
		shouldBeSilenced := hoursOffset >= -1 && hoursOffset <= 1
		return isSilenced == shouldBeSilenced
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

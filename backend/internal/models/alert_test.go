package models

import (
	"testing"
	"testing/quick"
	"time"

	"github.com/google/uuid"
)

// ========== Property 1: Alert Rule Creation Validation ==========
// Feature: alert-system, Property 1: Alert Rule Creation Validation
// For any valid alert rule configuration with metric, operator, threshold, and severity,
// creating the rule SHALL succeed and the rule SHALL be retrievable with all fields intact.
// Validates: Requirements 1.2, 1.3, 1.5

// TestAlertRuleValidMetrics 测试所有有效指标都能被识别
func TestAlertRuleValidMetrics(t *testing.T) {
	for _, metric := range ValidMetrics {
		if !IsValidMetric(metric) {
			t.Errorf("Valid metric %s was not recognized", metric)
		}
	}
}

// TestAlertRuleInvalidMetrics 测试无效指标被拒绝
func TestAlertRuleInvalidMetrics(t *testing.T) {
	invalidMetrics := []string{"invalid", "unknown", "test", "", "CPU", "Memory"}
	for _, metric := range invalidMetrics {
		if IsValidMetric(metric) {
			t.Errorf("Invalid metric %s was incorrectly recognized as valid", metric)
		}
	}
}

// TestAlertRuleValidOperators 测试所有有效运算符都能被识别
func TestAlertRuleValidOperators(t *testing.T) {
	for _, op := range ValidOperators {
		if !IsValidOperator(op) {
			t.Errorf("Valid operator %s was not recognized", op)
		}
	}
}

// TestAlertRuleInvalidOperators 测试无效运算符被拒绝
func TestAlertRuleInvalidOperators(t *testing.T) {
	invalidOps := []string{"invalid", ">", "<", "=", ">=", "<=", ""}
	for _, op := range invalidOps {
		if IsValidOperator(op) {
			t.Errorf("Invalid operator %s was incorrectly recognized as valid", op)
		}
	}
}

// TestAlertRuleValidSeverities 测试所有有效告警级别都能被识别
func TestAlertRuleValidSeverities(t *testing.T) {
	for _, severity := range ValidSeverities {
		if !IsValidSeverity(severity) {
			t.Errorf("Valid severity %s was not recognized", severity)
		}
	}
}

// TestAlertRuleInvalidSeverities 测试无效告警级别被拒绝
func TestAlertRuleInvalidSeverities(t *testing.T) {
	invalidSeverities := []string{"invalid", "high", "low", "medium", "", "CRITICAL"}
	for _, severity := range invalidSeverities {
		if IsValidSeverity(severity) {
			t.Errorf("Invalid severity %s was incorrectly recognized as valid", severity)
		}
	}
}

// TestAlertRuleToResponsePreservesFields 测试规则转换为响应时保留所有字段
func TestAlertRuleToResponsePreservesFields(t *testing.T) {
	rule := &AlertRule{
		ID:          uuid.New(),
		Name:        "Test Rule",
		Description: "Test Description",
		Metric:      "cpu",
		Operator:    "gt",
		Threshold:   80.5,
		Duration:    5,
		Severity:    "warning",
		InstanceIDs: "id1,id2,id3",
		Recipients:  "test@example.com,admin@example.com",
		Enabled:     true,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	resp := rule.ToResponse()

	if resp.ID != rule.ID.String() {
		t.Errorf("ID mismatch: expected %s, got %s", rule.ID.String(), resp.ID)
	}
	if resp.Name != rule.Name {
		t.Errorf("Name mismatch: expected %s, got %s", rule.Name, resp.Name)
	}
	if resp.Description != rule.Description {
		t.Errorf("Description mismatch: expected %s, got %s", rule.Description, resp.Description)
	}
	if resp.Metric != rule.Metric {
		t.Errorf("Metric mismatch: expected %s, got %s", rule.Metric, resp.Metric)
	}
	if resp.Operator != rule.Operator {
		t.Errorf("Operator mismatch: expected %s, got %s", rule.Operator, resp.Operator)
	}
	if resp.Threshold != rule.Threshold {
		t.Errorf("Threshold mismatch: expected %f, got %f", rule.Threshold, resp.Threshold)
	}
	if resp.Duration != rule.Duration {
		t.Errorf("Duration mismatch: expected %d, got %d", rule.Duration, resp.Duration)
	}
	if resp.Severity != rule.Severity {
		t.Errorf("Severity mismatch: expected %s, got %s", rule.Severity, resp.Severity)
	}
	if len(resp.InstanceIDs) != 3 {
		t.Errorf("InstanceIDs count mismatch: expected 3, got %d", len(resp.InstanceIDs))
	}
	if len(resp.Recipients) != 2 {
		t.Errorf("Recipients count mismatch: expected 2, got %d", len(resp.Recipients))
	}
	if resp.Enabled != rule.Enabled {
		t.Errorf("Enabled mismatch: expected %v, got %v", rule.Enabled, resp.Enabled)
	}
}

// TestAlertRuleToResponseWithEmptyLists 测试空列表的处理
func TestAlertRuleToResponseWithEmptyLists(t *testing.T) {
	rule := &AlertRule{
		ID:          uuid.New(),
		Name:        "Test Rule",
		Metric:      "cpu",
		Operator:    "gt",
		Threshold:   80,
		Severity:    "warning",
		InstanceIDs: "",
		Recipients:  "",
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	resp := rule.ToResponse()

	if len(resp.InstanceIDs) != 0 {
		t.Errorf("Expected empty InstanceIDs, got %v", resp.InstanceIDs)
	}
	if len(resp.Recipients) != 0 {
		t.Errorf("Expected empty Recipients, got %v", resp.Recipients)
	}
}

// Property-based test: For any valid metric, operator, and severity combination,
// the validation functions should return true
func TestAlertRuleValidCombinationsProperty(t *testing.T) {
	f := func(metricIdx, opIdx, sevIdx uint8) bool {
		// 使用模运算确保索引在有效范围内
		metric := ValidMetrics[int(metricIdx)%len(ValidMetrics)]
		op := ValidOperators[int(opIdx)%len(ValidOperators)]
		severity := ValidSeverities[int(sevIdx)%len(ValidSeverities)]

		return IsValidMetric(metric) && IsValidOperator(op) && IsValidSeverity(severity)
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// ========== Helper Function Tests ==========

func TestSplitAndTrim(t *testing.T) {
	tests := []struct {
		input    string
		expected []string
	}{
		{"a,b,c", []string{"a", "b", "c"}},
		{"a, b, c", []string{"a", "b", "c"}},
		{" a , b , c ", []string{"a", "b", "c"}},
		{"", []string{}},
		{"a", []string{"a"}},
		{"a,,b", []string{"a", "b"}},
		{",a,b,", []string{"a", "b"}},
	}

	for _, tt := range tests {
		result := splitAndTrim(tt.input)
		if len(result) != len(tt.expected) {
			t.Errorf("splitAndTrim(%q): expected %v, got %v", tt.input, tt.expected, result)
			continue
		}
		for i, v := range result {
			if v != tt.expected[i] {
				t.Errorf("splitAndTrim(%q)[%d]: expected %q, got %q", tt.input, i, tt.expected[i], v)
			}
		}
	}
}

func TestJoinStrings(t *testing.T) {
	tests := []struct {
		input    []string
		expected string
	}{
		{[]string{"a", "b", "c"}, "a,b,c"},
		{[]string{"a"}, "a"},
		{[]string{}, ""},
	}

	for _, tt := range tests {
		result := JoinStrings(tt.input)
		if result != tt.expected {
			t.Errorf("JoinStrings(%v): expected %q, got %q", tt.input, tt.expected, result)
		}
	}
}

// Property-based test: splitAndTrim and JoinStrings should be inverse operations
// for clean inputs (no extra spaces or empty elements)
func TestSplitJoinRoundTrip(t *testing.T) {
	f := func(parts []string) bool {
		// 过滤掉空字符串和包含逗号的字符串
		clean := make([]string, 0, len(parts))
		for _, p := range parts {
			if p != "" && len(p) < 50 && !containsComma(p) {
				clean = append(clean, p)
			}
		}
		if len(clean) == 0 {
			return true // 空输入跳过
		}

		joined := JoinStrings(clean)
		split := splitAndTrim(joined)

		if len(split) != len(clean) {
			return false
		}
		for i, v := range split {
			if v != clean[i] {
				return false
			}
		}
		return true
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

func containsComma(s string) bool {
	for _, c := range s {
		if c == ',' {
			return true
		}
	}
	return false
}

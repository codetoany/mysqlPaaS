package services

import (
	"testing"
	"testing/quick"

	"github.com/dbaas/mysql-platform/internal/models"
)

// ========== Property 9: Email Configuration Validation ==========
// Feature: alert-system, Property 9: Email Configuration Validation
// For any email configuration, invalid SMTP settings (empty host, invalid port, empty credentials)
// SHALL be rejected with appropriate error messages.
// Validates: Requirements 2.2, 2.5

// TestValidateConfigEmptyHost 测试空SMTP主机被拒绝
func TestValidateConfigEmptyHost(t *testing.T) {
	config := &models.EmailConfig{
		SMTPHost:  "",
		SMTPPort:  587,
		Username:  "user@example.com",
		Password:  "password",
		FromEmail: "noreply@example.com",
	}

	err := ValidateConfig(config)
	if err == nil {
		t.Error("Expected error for empty SMTP host, got nil")
	}
}

// TestValidateConfigInvalidPort 测试无效端口被拒绝
func TestValidateConfigInvalidPort(t *testing.T) {
	invalidPorts := []int{0, -1, -100, 65536, 100000}

	for _, port := range invalidPorts {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  port,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: "noreply@example.com",
		}

		err := ValidateConfig(config)
		if err == nil {
			t.Errorf("Expected error for invalid port %d, got nil", port)
		}
	}
}

// TestValidateConfigValidPorts 测试有效端口被接受
func TestValidateConfigValidPorts(t *testing.T) {
	validPorts := []int{25, 465, 587, 2525, 1, 65535}

	for _, port := range validPorts {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  port,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: "noreply@example.com",
		}

		err := ValidateConfig(config)
		if err != nil {
			t.Errorf("Expected no error for valid port %d, got: %v", port, err)
		}
	}
}

// TestValidateConfigEmptyUsername 测试空用户名被拒绝
func TestValidateConfigEmptyUsername(t *testing.T) {
	config := &models.EmailConfig{
		SMTPHost:  "smtp.example.com",
		SMTPPort:  587,
		Username:  "",
		Password:  "password",
		FromEmail: "noreply@example.com",
	}

	err := ValidateConfig(config)
	if err == nil {
		t.Error("Expected error for empty username, got nil")
	}
}

// TestValidateConfigEmptyPassword 测试空密码被拒绝
func TestValidateConfigEmptyPassword(t *testing.T) {
	config := &models.EmailConfig{
		SMTPHost:  "smtp.example.com",
		SMTPPort:  587,
		Username:  "user@example.com",
		Password:  "",
		FromEmail: "noreply@example.com",
	}

	err := ValidateConfig(config)
	if err == nil {
		t.Error("Expected error for empty password, got nil")
	}
}

// TestValidateConfigEmptyFromEmail 测试空发件人邮箱被拒绝
func TestValidateConfigEmptyFromEmail(t *testing.T) {
	config := &models.EmailConfig{
		SMTPHost:  "smtp.example.com",
		SMTPPort:  587,
		Username:  "user@example.com",
		Password:  "password",
		FromEmail: "",
	}

	err := ValidateConfig(config)
	if err == nil {
		t.Error("Expected error for empty from email, got nil")
	}
}

// TestValidateConfigInvalidFromEmail 测试无效发件人邮箱格式被拒绝
func TestValidateConfigInvalidFromEmail(t *testing.T) {
	invalidEmails := []string{
		"invalid",
		"invalid@",
		"@example.com",
		"invalid@example",
		"invalid@@example.com",
		"invalid @example.com",
	}

	for _, email := range invalidEmails {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  587,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: email,
		}

		err := ValidateConfig(config)
		if err == nil {
			t.Errorf("Expected error for invalid email %q, got nil", email)
		}
	}
}

// TestValidateConfigValidEmails 测试有效邮箱格式被接受
func TestValidateConfigValidEmails(t *testing.T) {
	validEmails := []string{
		"user@example.com",
		"user.name@example.com",
		"user+tag@example.com",
		"user@sub.example.com",
		"user123@example123.com",
	}

	for _, email := range validEmails {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  587,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: email,
		}

		err := ValidateConfig(config)
		if err != nil {
			t.Errorf("Expected no error for valid email %q, got: %v", email, err)
		}
	}
}

// TestValidateConfigValidConfiguration 测试完整有效配置被接受
func TestValidateConfigValidConfiguration(t *testing.T) {
	config := &models.EmailConfig{
		SMTPHost:  "smtp.example.com",
		SMTPPort:  587,
		Username:  "user@example.com",
		Password:  "password123",
		FromEmail: "noreply@example.com",
		FromName:  "MySQL PaaS",
		Enabled:   true,
	}

	err := ValidateConfig(config)
	if err != nil {
		t.Errorf("Expected no error for valid configuration, got: %v", err)
	}
}

// Property-based test: Any configuration with empty required fields should fail validation
func TestValidateConfigPropertyEmptyFields(t *testing.T) {
	f := func(hostEmpty, usernameEmpty, passwordEmpty, fromEmailEmpty bool) bool {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  587,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: "noreply@example.com",
		}

		if hostEmpty {
			config.SMTPHost = ""
		}
		if usernameEmpty {
			config.Username = ""
		}
		if passwordEmpty {
			config.Password = ""
		}
		if fromEmailEmpty {
			config.FromEmail = ""
		}

		err := ValidateConfig(config)

		// 如果任何必填字段为空，应该返回错误
		hasEmptyField := hostEmpty || usernameEmpty || passwordEmpty || fromEmailEmpty
		if hasEmptyField {
			return err != nil
		}
		return err == nil
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// Property-based test: Port validation - only ports 1-65535 should be valid
func TestValidateConfigPropertyPortRange(t *testing.T) {
	f := func(port int) bool {
		config := &models.EmailConfig{
			SMTPHost:  "smtp.example.com",
			SMTPPort:  port,
			Username:  "user@example.com",
			Password:  "password",
			FromEmail: "noreply@example.com",
		}

		err := ValidateConfig(config)

		isValidPort := port >= 1 && port <= 65535
		if isValidPort {
			return err == nil
		}
		return err != nil
	}

	if err := quick.Check(f, &quick.Config{MaxCount: 100}); err != nil {
		t.Error(err)
	}
}

// ========== Helper Function Tests ==========

func TestIsValidEmail(t *testing.T) {
	tests := []struct {
		email    string
		expected bool
	}{
		{"user@example.com", true},
		{"user.name@example.com", true},
		{"user+tag@example.com", true},
		{"user@sub.example.com", true},
		{"", false},
		{"invalid", false},
		{"invalid@", false},
		{"@example.com", false},
		{"invalid@example", false},
	}

	for _, tt := range tests {
		result := isValidEmail(tt.email)
		if result != tt.expected {
			t.Errorf("isValidEmail(%q): expected %v, got %v", tt.email, tt.expected, result)
		}
	}
}

func TestGetMetricDisplayName(t *testing.T) {
	tests := []struct {
		metric   string
		expected string
	}{
		{"cpu", "CPU 使用率"},
		{"memory", "内存使用率"},
		{"disk", "磁盘使用率"},
		{"connections", "连接数"},
		{"replication_lag", "复制延迟"},
		{"slow_queries", "慢查询数"},
		{"unknown", "unknown"},
	}

	for _, tt := range tests {
		result := getMetricDisplayName(tt.metric)
		if result != tt.expected {
			t.Errorf("getMetricDisplayName(%q): expected %q, got %q", tt.metric, tt.expected, result)
		}
	}
}

func TestFormatMetricValue(t *testing.T) {
	tests := []struct {
		metric   string
		value    float64
		expected string
	}{
		{"cpu", 85.5, "85.5%"},
		{"memory", 70.0, "70.0%"},
		{"disk", 50.25, "50.2%"},
		{"connections", 100, "100"},
		{"slow_queries", 5, "5"},
		{"replication_lag", 10, "10 秒"},
	}

	for _, tt := range tests {
		result := formatMetricValue(tt.metric, tt.value)
		if result != tt.expected {
			t.Errorf("formatMetricValue(%q, %f): expected %q, got %q", tt.metric, tt.value, tt.expected, result)
		}
	}
}

func TestGetSeverityDisplayName(t *testing.T) {
	tests := []struct {
		severity string
		expected string
	}{
		{"critical", "严重"},
		{"warning", "警告"},
		{"info", "信息"},
		{"unknown", "unknown"},
	}

	for _, tt := range tests {
		result := getSeverityDisplayName(tt.severity)
		if result != tt.expected {
			t.Errorf("getSeverityDisplayName(%q): expected %q, got %q", tt.severity, tt.expected, result)
		}
	}
}

func TestGetSeverityColor(t *testing.T) {
	tests := []struct {
		severity string
		expected string
	}{
		{"critical", "#ef4444"},
		{"warning", "#f59e0b"},
		{"info", "#3b82f6"},
		{"unknown", "#6b7280"},
	}

	for _, tt := range tests {
		result := getSeverityColor(tt.severity)
		if result != tt.expected {
			t.Errorf("getSeverityColor(%q): expected %q, got %q", tt.severity, tt.expected, result)
		}
	}
}

package services

import (
	"bytes"
	"crypto/tls"
	"fmt"
	"html/template"
	"net/smtp"
	"strings"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
)

// EmailService 邮件服务
type EmailService struct {
	config *models.EmailConfig
}

// NewEmailService 创建邮件服务实例
func NewEmailService() *EmailService {
	return &EmailService{}
}

// LoadConfig 从数据库加载邮件配置
func (s *EmailService) LoadConfig() error {
	var config models.EmailConfig
	if err := database.DB.First(&config).Error; err != nil {
		return fmt.Errorf("failed to load email config: %w", err)
	}
	s.config = &config
	return nil
}

// SetConfig 设置邮件配置
func (s *EmailService) SetConfig(config *models.EmailConfig) {
	s.config = config
}

// GetConfig 获取当前配置
func (s *EmailService) GetConfig() *models.EmailConfig {
	return s.config
}

// ValidateConfig 验证邮件配置
func ValidateConfig(config *models.EmailConfig) error {
	if config.SMTPHost == "" {
		return fmt.Errorf("SMTP host is required")
	}
	if config.SMTPPort <= 0 || config.SMTPPort > 65535 {
		return fmt.Errorf("invalid SMTP port: must be between 1 and 65535")
	}
	if config.Username == "" {
		return fmt.Errorf("username is required")
	}
	if config.Password == "" {
		return fmt.Errorf("password is required")
	}
	if config.FromEmail == "" {
		return fmt.Errorf("from email is required")
	}
	if !isValidEmail(config.FromEmail) {
		return fmt.Errorf("invalid from email format")
	}
	return nil
}

// isValidEmail 简单的邮箱格式验证
func isValidEmail(email string) bool {
	if email == "" {
		return false
	}
	// 检查是否包含空格
	if strings.Contains(email, " ") {
		return false
	}
	parts := strings.Split(email, "@")
	if len(parts) != 2 {
		return false
	}
	if parts[0] == "" || parts[1] == "" {
		return false
	}
	if !strings.Contains(parts[1], ".") {
		return false
	}
	return true
}

// TestConnection 测试SMTP连接
func (s *EmailService) TestConnection() error {
	if s.config == nil {
		return fmt.Errorf("email config not loaded")
	}

	addr := fmt.Sprintf("%s:%d", s.config.SMTPHost, s.config.SMTPPort)
	
	// 创建TLS配置
	tlsConfig := &tls.Config{
		ServerName: s.config.SMTPHost,
	}

	// 尝试连接
	var conn *tls.Conn
	var err error

	if s.config.SMTPPort == 465 {
		// SSL/TLS 直接连接
		conn, err = tls.Dial("tcp", addr, tlsConfig)
		if err != nil {
			return fmt.Errorf("failed to connect to SMTP server: %w", err)
		}
		defer conn.Close()
	}

	// 创建SMTP客户端
	auth := smtp.PlainAuth("", s.config.Username, s.config.Password, s.config.SMTPHost)
	
	// 发送测试邮件到自己
	testMsg := s.buildTestEmail()
	to := []string{s.config.FromEmail}
	
	if s.config.SMTPPort == 465 {
		// 使用已建立的TLS连接
		client, err := smtp.NewClient(conn, s.config.SMTPHost)
		if err != nil {
			return fmt.Errorf("failed to create SMTP client: %w", err)
		}
		defer client.Close()

		if err = client.Auth(auth); err != nil {
			return fmt.Errorf("SMTP authentication failed: %w", err)
		}

		if err = client.Mail(s.config.FromEmail); err != nil {
			return fmt.Errorf("failed to set sender: %w", err)
		}

		for _, addr := range to {
			if err = client.Rcpt(addr); err != nil {
				return fmt.Errorf("failed to set recipient: %w", err)
			}
		}

		w, err := client.Data()
		if err != nil {
			return fmt.Errorf("failed to get data writer: %w", err)
		}

		_, err = w.Write([]byte(testMsg))
		if err != nil {
			return fmt.Errorf("failed to write message: %w", err)
		}

		err = w.Close()
		if err != nil {
			return fmt.Errorf("failed to close data writer: %w", err)
		}

		return client.Quit()
	}

	// 使用STARTTLS (端口587或25)
	err = smtp.SendMail(addr, auth, s.config.FromEmail, to, []byte(testMsg))
	if err != nil {
		return fmt.Errorf("failed to send test email: %w", err)
	}

	return nil
}

// buildTestEmail 构建测试邮件
func (s *EmailService) buildTestEmail() string {
	fromName := s.config.FromName
	if fromName == "" {
		fromName = "MySQL PaaS"
	}

	return fmt.Sprintf(
		"From: %s <%s>\r\n"+
			"To: %s\r\n"+
			"Subject: MySQL PaaS 邮件配置测试\r\n"+
			"MIME-Version: 1.0\r\n"+
			"Content-Type: text/html; charset=UTF-8\r\n"+
			"\r\n"+
			"<html><body>"+
			"<h2>邮件配置测试成功</h2>"+
			"<p>如果您收到此邮件，说明 MySQL PaaS 平台的邮件配置已正确设置。</p>"+
			"<p>测试时间: %s</p>"+
			"</body></html>",
		fromName, s.config.FromEmail,
		s.config.FromEmail,
		time.Now().Format("2006-01-02 15:04:05"),
	)
}


// SendTestEmail 发送测试邮件到指定地址
func (s *EmailService) SendTestEmail(config *models.EmailConfig, toEmail string) error {
	if config == nil {
		return fmt.Errorf("email config is nil")
	}

	if err := ValidateConfig(config); err != nil {
		return err
	}

	if !isValidEmail(toEmail) {
		return fmt.Errorf("invalid recipient email: %s", toEmail)
	}

	fromName := config.FromName
	if fromName == "" {
		fromName = "MySQL PaaS"
	}

	subject := "MySQL PaaS 邮件配置测试"
	body := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #3b82f6; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 8px 8px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin:0;">✉️ 邮件配置测试</h2>
        </div>
        <div class="content">
            <p>如果您收到此邮件，说明 MySQL PaaS 平台的邮件配置已正确设置。</p>
            <p><strong>测试时间:</strong> %s</p>
            <p><strong>SMTP 服务器:</strong> %s:%d</p>
        </div>
    </div>
</body>
</html>
`, time.Now().Format("2006-01-02 15:04:05"), config.SMTPHost, config.SMTPPort)

	msg := fmt.Sprintf(
		"From: %s <%s>\r\n"+
			"To: %s\r\n"+
			"Subject: %s\r\n"+
			"MIME-Version: 1.0\r\n"+
			"Content-Type: text/html; charset=UTF-8\r\n"+
			"\r\n"+
			"%s",
		fromName, config.FromEmail,
		toEmail,
		subject,
		body,
	)

	addr := fmt.Sprintf("%s:%d", config.SMTPHost, config.SMTPPort)
	auth := smtp.PlainAuth("", config.Username, config.Password, config.SMTPHost)

	return smtp.SendMail(addr, auth, config.FromEmail, []string{toEmail}, []byte(msg))
}

// SendAlertEmail 发送告警邮件
func (s *EmailService) SendAlertEmail(event *models.AlertEvent, rule *models.AlertRule, recipients []string) error {
	if s.config == nil {
		if err := s.LoadConfig(); err != nil {
			return err
		}
	}

	if !s.config.Enabled {
		return fmt.Errorf("email service is disabled")
	}

	if len(recipients) == 0 {
		return fmt.Errorf("no recipients specified")
	}

	// 验证收件人邮箱
	for _, r := range recipients {
		if !isValidEmail(r) {
			return fmt.Errorf("invalid recipient email: %s", r)
		}
	}

	subject := s.buildAlertSubject(event, rule)
	body, err := s.buildAlertBody(event, rule)
	if err != nil {
		return fmt.Errorf("failed to build email body: %w", err)
	}

	return s.sendEmail(recipients, subject, body)
}

// SendRecoveryEmail 发送恢复邮件
func (s *EmailService) SendRecoveryEmail(event *models.AlertEvent, rule *models.AlertRule, recipients []string) error {
	if s.config == nil {
		if err := s.LoadConfig(); err != nil {
			return err
		}
	}

	if !s.config.Enabled {
		return fmt.Errorf("email service is disabled")
	}

	if len(recipients) == 0 {
		return fmt.Errorf("no recipients specified")
	}

	subject := s.buildRecoverySubject(event, rule)
	body, err := s.buildRecoveryBody(event, rule)
	if err != nil {
		return fmt.Errorf("failed to build email body: %w", err)
	}

	return s.sendEmail(recipients, subject, body)
}

// sendEmail 发送邮件
func (s *EmailService) sendEmail(to []string, subject, body string) error {
	fromName := s.config.FromName
	if fromName == "" {
		fromName = "MySQL PaaS"
	}

	msg := fmt.Sprintf(
		"From: %s <%s>\r\n"+
			"To: %s\r\n"+
			"Subject: %s\r\n"+
			"MIME-Version: 1.0\r\n"+
			"Content-Type: text/html; charset=UTF-8\r\n"+
			"\r\n"+
			"%s",
		fromName, s.config.FromEmail,
		strings.Join(to, ","),
		subject,
		body,
	)

	addr := fmt.Sprintf("%s:%d", s.config.SMTPHost, s.config.SMTPPort)
	auth := smtp.PlainAuth("", s.config.Username, s.config.Password, s.config.SMTPHost)

	return smtp.SendMail(addr, auth, s.config.FromEmail, to, []byte(msg))
}

// buildAlertSubject 构建告警邮件主题
func (s *EmailService) buildAlertSubject(event *models.AlertEvent, rule *models.AlertRule) string {
	severityText := map[string]string{
		"critical": "🔴 严重",
		"warning":  "🟡 警告",
		"info":     "🔵 信息",
	}

	sev := severityText[event.Severity]
	if sev == "" {
		sev = event.Severity
	}

	return fmt.Sprintf("[%s] %s - %s", sev, rule.Name, event.InstanceName)
}

// buildRecoverySubject 构建恢复邮件主题
func (s *EmailService) buildRecoverySubject(event *models.AlertEvent, rule *models.AlertRule) string {
	return fmt.Sprintf("[✅ 已恢复] %s - %s", rule.Name, event.InstanceName)
}

// buildAlertBody 构建告警邮件正文
func (s *EmailService) buildAlertBody(event *models.AlertEvent, rule *models.AlertRule) (string, error) {
	tmpl := `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: {{.HeaderColor}}; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 8px 8px; }
        .metric { background: white; padding: 15px; margin: 10px 0; border-radius: 4px; border-left: 4px solid {{.HeaderColor}}; }
        .label { color: #666; font-size: 12px; }
        .value { font-size: 18px; font-weight: bold; }
        .footer { margin-top: 20px; font-size: 12px; color: #999; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin:0;">⚠️ 告警通知</h2>
            <p style="margin:5px 0 0 0;">{{.RuleName}}</p>
        </div>
        <div class="content">
            <div class="metric">
                <div class="label">实例名称</div>
                <div class="value">{{.InstanceName}}</div>
            </div>
            <div class="metric">
                <div class="label">告警指标</div>
                <div class="value">{{.MetricName}}</div>
            </div>
            <div class="metric">
                <div class="label">当前值 / 阈值</div>
                <div class="value">{{.CurrentValue}} / {{.Threshold}}</div>
            </div>
            <div class="metric">
                <div class="label">告警级别</div>
                <div class="value">{{.SeverityText}}</div>
            </div>
            <div class="metric">
                <div class="label">触发时间</div>
                <div class="value">{{.FiredAt}}</div>
            </div>
            <div class="footer">
                <p>此邮件由 MySQL PaaS 平台自动发送，请勿直接回复。</p>
            </div>
        </div>
    </div>
</body>
</html>
`

	data := map[string]interface{}{
		"RuleName":     rule.Name,
		"InstanceName": event.InstanceName,
		"MetricName":   getMetricDisplayName(event.Metric),
		"CurrentValue": formatMetricValue(event.Metric, event.Value),
		"Threshold":    formatMetricValue(event.Metric, event.Threshold),
		"SeverityText": getSeverityDisplayName(event.Severity),
		"FiredAt":      event.FiredAt.Format("2006-01-02 15:04:05"),
		"HeaderColor":  getSeverityColor(event.Severity),
	}

	t, err := template.New("alert").Parse(tmpl)
	if err != nil {
		return "", err
	}

	var buf bytes.Buffer
	if err := t.Execute(&buf, data); err != nil {
		return "", err
	}

	return buf.String(), nil
}

// buildRecoveryBody 构建恢复邮件正文
func (s *EmailService) buildRecoveryBody(event *models.AlertEvent, rule *models.AlertRule) (string, error) {
	tmpl := `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #10b981; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 8px 8px; }
        .metric { background: white; padding: 15px; margin: 10px 0; border-radius: 4px; border-left: 4px solid #10b981; }
        .label { color: #666; font-size: 12px; }
        .value { font-size: 18px; font-weight: bold; }
        .footer { margin-top: 20px; font-size: 12px; color: #999; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin:0;">✅ 告警已恢复</h2>
            <p style="margin:5px 0 0 0;">{{.RuleName}}</p>
        </div>
        <div class="content">
            <div class="metric">
                <div class="label">实例名称</div>
                <div class="value">{{.InstanceName}}</div>
            </div>
            <div class="metric">
                <div class="label">告警指标</div>
                <div class="value">{{.MetricName}}</div>
            </div>
            <div class="metric">
                <div class="label">触发时间</div>
                <div class="value">{{.FiredAt}}</div>
            </div>
            <div class="metric">
                <div class="label">恢复时间</div>
                <div class="value">{{.ResolvedAt}}</div>
            </div>
            <div class="metric">
                <div class="label">持续时长</div>
                <div class="value">{{.Duration}}</div>
            </div>
            <div class="footer">
                <p>此邮件由 MySQL PaaS 平台自动发送，请勿直接回复。</p>
            </div>
        </div>
    </div>
</body>
</html>
`

	resolvedAt := time.Now()
	if event.ResolvedAt != nil {
		resolvedAt = *event.ResolvedAt
	}

	duration := resolvedAt.Sub(event.FiredAt)

	data := map[string]interface{}{
		"RuleName":     rule.Name,
		"InstanceName": event.InstanceName,
		"MetricName":   getMetricDisplayName(event.Metric),
		"FiredAt":      event.FiredAt.Format("2006-01-02 15:04:05"),
		"ResolvedAt":   resolvedAt.Format("2006-01-02 15:04:05"),
		"Duration":     formatDuration(duration),
	}

	t, err := template.New("recovery").Parse(tmpl)
	if err != nil {
		return "", err
	}

	var buf bytes.Buffer
	if err := t.Execute(&buf, data); err != nil {
		return "", err
	}

	return buf.String(), nil
}

// getMetricDisplayName 获取指标显示名称
func getMetricDisplayName(metric string) string {
	names := map[string]string{
		"cpu":             "CPU 使用率",
		"memory":          "内存使用率",
		"disk":            "磁盘使用率",
		"connections":     "连接数",
		"replication_lag": "复制延迟",
		"slow_queries":    "慢查询数",
	}
	if name, ok := names[metric]; ok {
		return name
	}
	return metric
}

// formatMetricValue 格式化指标值
func formatMetricValue(metric string, value float64) string {
	switch metric {
	case "cpu", "memory", "disk":
		return fmt.Sprintf("%.1f%%", value)
	case "connections", "slow_queries":
		return fmt.Sprintf("%.0f", value)
	case "replication_lag":
		return fmt.Sprintf("%.0f 秒", value)
	default:
		return fmt.Sprintf("%.2f", value)
	}
}

// getSeverityDisplayName 获取告警级别显示名称
func getSeverityDisplayName(severity string) string {
	names := map[string]string{
		"critical": "严重",
		"warning":  "警告",
		"info":     "信息",
	}
	if name, ok := names[severity]; ok {
		return name
	}
	return severity
}

// getSeverityColor 获取告警级别颜色
func getSeverityColor(severity string) string {
	colors := map[string]string{
		"critical": "#ef4444",
		"warning":  "#f59e0b",
		"info":     "#3b82f6",
	}
	if color, ok := colors[severity]; ok {
		return color
	}
	return "#6b7280"
}

// formatDuration 格式化持续时间
func formatDuration(d time.Duration) string {
	if d < time.Minute {
		return fmt.Sprintf("%d 秒", int(d.Seconds()))
	}
	if d < time.Hour {
		return fmt.Sprintf("%d 分钟", int(d.Minutes()))
	}
	hours := int(d.Hours())
	minutes := int(d.Minutes()) % 60
	if minutes == 0 {
		return fmt.Sprintf("%d 小时", hours)
	}
	return fmt.Sprintf("%d 小时 %d 分钟", hours, minutes)
}

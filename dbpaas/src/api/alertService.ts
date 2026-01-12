import request from './request';

// ========== Alert Rules ==========

export interface AlertRule {
    id: string;
    name: string;
    description: string;
    metric: string;
    operator: string;
    threshold: number;
    duration: number;
    severity: string;
    instanceIds: string[];
    recipients: string[];
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface AlertRuleQueryParams {
    page?: number;
    size?: number;
    metric?: string;
    severity?: string;
    enabled?: string;
}

export interface AlertRuleListResponse {
    items: AlertRule[];
    total: number;
    page: number;
    size: number;
}

export interface CreateAlertRuleRequest {
    name: string;
    description?: string;
    metric: string;
    operator: string;
    threshold: number;
    duration?: number;
    severity: string;
    instanceIds?: string[];
    recipients?: string[];
    enabled?: boolean;
}

export interface UpdateAlertRuleRequest {
    name?: string;
    description?: string;
    metric?: string;
    operator?: string;
    threshold?: number;
    duration?: number;
    severity?: string;
    instanceIds?: string[];
    recipients?: string[];
    enabled?: boolean;
}

// 获取告警规则列表
export const getAlertRules = (params?: AlertRuleQueryParams): Promise<AlertRuleListResponse> => {
    return request.get('/alerts/rules', { params });
};

// 获取单个告警规则
export const getAlertRule = (id: string): Promise<AlertRule> => {
    return request.get(`/alerts/rules/${id}`);
};

// 创建告警规则
export const createAlertRule = (data: CreateAlertRuleRequest): Promise<AlertRule> => {
    return request.post('/alerts/rules', data);
};

// 更新告警规则
export const updateAlertRule = (id: string, data: UpdateAlertRuleRequest): Promise<AlertRule> => {
    return request.put(`/alerts/rules/${id}`, data);
};

// 删除告警规则
export const deleteAlertRule = (id: string): Promise<void> => {
    return request.delete(`/alerts/rules/${id}`);
};

// 切换告警规则状态
export const toggleAlertRule = (id: string): Promise<AlertRule> => {
    return request.post(`/alerts/rules/${id}/toggle`);
};


// ========== Alert Events ==========

export interface AlertEvent {
    id: string;
    ruleId: string;
    ruleName: string;
    instanceId: string;
    instanceName: string;
    metric: string;
    value: number;
    threshold: number;
    severity: string;
    status: string;
    firedAt: string;
    resolvedAt?: string;
    ackedBy?: string;
    ackedAt?: string;
    closedBy?: string;
    closedAt?: string;
    silenced: boolean;
    createdAt: string;
}

export interface AlertEventQueryParams {
    page?: number;
    size?: number;
    status?: string;
    severity?: string;
    instanceId?: string;
    ruleId?: string;
    startTime?: string;
    endTime?: string;
}

export interface AlertEventListResponse {
    items: AlertEvent[];
    total: number;
    page: number;
    size: number;
}

export interface BatchAlertActionRequest {
    eventIds: string[];
    action: 'acknowledge' | 'close';
}

// 获取告警事件列表
export const getAlertEvents = (params?: AlertEventQueryParams): Promise<AlertEventListResponse> => {
    return request.get('/alerts/events', { params });
};

// 获取告警事件详情
export const getAlertEvent = (id: string): Promise<AlertEvent> => {
    return request.get(`/alerts/events/${id}`);
};

// 确认告警
export const acknowledgeAlert = (id: string): Promise<void> => {
    return request.post(`/alerts/events/${id}/acknowledge`);
};

// 关闭告警
export const closeAlert = (id: string): Promise<void> => {
    return request.post(`/alerts/events/${id}/close`);
};

// 批量操作告警
export const batchAlertAction = (data: BatchAlertActionRequest): Promise<{ message: string; count: number }> => {
    return request.post('/alerts/events/batch', data);
};

// 导出告警事件
export const exportAlerts = (params?: AlertEventQueryParams): void => {
    const queryString = new URLSearchParams(params as Record<string, string>).toString();
    const token = localStorage.getItem('token');
    const url = `/api/v1/alerts/events/export?${queryString}&token=${token}`;
    window.open(url, '_blank');
};


// ========== Alert Silences ==========

export interface AlertSilence {
    id: string;
    ruleId?: string;
    ruleName?: string;
    instanceId?: string;
    instanceName?: string;
    reason: string;
    startTime: string;
    endTime: string;
    createdBy: string;
    active: boolean;
    createdAt: string;
}

export interface AlertSilenceQueryParams {
    page?: number;
    size?: number;
    active?: string;
}

export interface AlertSilenceListResponse {
    items: AlertSilence[];
    total: number;
    page: number;
    size: number;
}

export interface CreateAlertSilenceRequest {
    ruleId?: string;
    instanceId?: string;
    reason: string;
    duration: number; // 分钟
}

// 获取静默规则列表
export const getAlertSilences = (params?: AlertSilenceQueryParams): Promise<AlertSilenceListResponse> => {
    return request.get('/alerts/silences', { params });
};

// 创建静默规则
export const createAlertSilence = (data: CreateAlertSilenceRequest): Promise<AlertSilence> => {
    return request.post('/alerts/silences', data);
};

// 删除静默规则
export const deleteAlertSilence = (id: string): Promise<void> => {
    return request.delete(`/alerts/silences/${id}`);
};

// 提前结束静默
export const endAlertSilence = (id: string): Promise<void> => {
    return request.post(`/alerts/silences/${id}/end`);
};

// ========== Alert Statistics ==========

export interface TopAlertRule {
    ruleId: string;
    ruleName: string;
    count: number;
}

export interface TopAlertInstance {
    instanceId: string;
    instanceName: string;
    count: number;
}

export interface AlertStats {
    totalActive: number;
    bySeverity: Record<string, number>;
    byStatus: Record<string, number>;
    todayCount: number;
    weekCount: number;
    topRules: TopAlertRule[];
    topInstances: TopAlertInstance[];
}

// 获取告警统计
export const getAlertStats = (): Promise<AlertStats> => {
    return request.get('/alerts/stats');
};


// ========== Email Config ==========

export interface EmailConfig {
    id: string;
    smtpHost: string;
    smtpPort: number;
    username: string;
    fromEmail: string;
    fromName: string;
    enabled: boolean;
    updatedAt: string;
}

export interface UpdateEmailConfigRequest {
    smtpHost: string;
    smtpPort: number;
    username: string;
    password?: string;
    fromEmail: string;
    fromName?: string;
    enabled?: boolean;
}

export interface TestEmailRequest {
    toEmail: string;
}

// 获取邮件配置
export const getEmailConfig = (): Promise<EmailConfig> => {
    return request.get('/alerts/email-config');
};

// 更新邮件配置
export const updateEmailConfig = (data: UpdateEmailConfigRequest): Promise<EmailConfig> => {
    return request.put('/alerts/email-config', data);
};

// 测试邮件配置
export const testEmailConfig = (data: TestEmailRequest): Promise<{ message: string }> => {
    return request.post('/alerts/email-config/test', data);
};

// ========== Constants ==========

export const ALERT_METRICS = [
    { value: 'cpu', label: 'CPU 使用率' },
    { value: 'memory', label: '内存使用率' },
    { value: 'disk', label: '磁盘使用率' },
    { value: 'connections', label: '连接数' },
    { value: 'replication_lag', label: '复制延迟' },
    { value: 'slow_queries', label: '慢查询数' },
];

export const ALERT_OPERATORS = [
    { value: 'gt', label: '大于' },
    { value: 'lt', label: '小于' },
    { value: 'eq', label: '等于' },
];

export const ALERT_SEVERITIES = [
    { value: 'critical', label: '严重', color: 'red' },
    { value: 'warning', label: '警告', color: 'orange' },
    { value: 'info', label: '信息', color: 'blue' },
];

export const ALERT_STATUSES = [
    { value: 'firing', label: '触发中', color: 'red' },
    { value: 'acknowledged', label: '已确认', color: 'orange' },
    { value: 'resolved', label: '已恢复', color: 'green' },
    { value: 'closed', label: '已关闭', color: 'gray' },
];

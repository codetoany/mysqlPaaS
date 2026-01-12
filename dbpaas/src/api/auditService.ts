import request from './request';

// 审计日志
export interface AuditLog {
    id: string;
    user: string;
    action: string;
    resource: string;
    resourceType: string;
    details: string;
    ipAddress: string;
    userAgent: string;
    status: string;
    createdAt: string;
}

// 审计日志查询参数
export interface AuditLogQueryParams {
    user?: string;
    action?: string;
    resourceType?: string;
    startTime?: string;
    endTime?: string;
    page?: number;
    size?: number;
}

// 审计日志列表响应
export interface AuditLogListResponse {
    items: AuditLog[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 系统事件
export interface SystemEvent {
    id: string;
    type: string;
    level: string;
    title: string;
    message: string;
    source: string;
    createdAt: string;
}

// 系统事件查询参数
export interface SystemEventQueryParams {
    type?: string;
    level?: string;
    startTime?: string;
    endTime?: string;
    page?: number;
    size?: number;
}

// 系统事件列表响应
export interface SystemEventListResponse {
    items: SystemEvent[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 获取审计日志（需要管理员权限）
export const getAuditLogs = (params?: AuditLogQueryParams): Promise<AuditLogListResponse> => {
    return request.get('/audit/logs', { params });
};

// 获取系统事件（需要管理员权限）
export const getSystemEvents = (params?: SystemEventQueryParams): Promise<SystemEventListResponse> => {
    return request.get('/audit/events', { params });
};

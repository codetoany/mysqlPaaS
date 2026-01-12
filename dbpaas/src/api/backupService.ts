import request from './request';

// 备份列表查询参数
export interface BackupQueryParams {
    instanceId?: string;
    page?: number;
    size?: number;
}

// 备份信息
export interface Backup {
    id: string;
    name: string;
    instanceId: string;
    instance: string;
    type: string;
    status: string;
    size: string;
    created: string;
    creator: string;
    retention: string;
}

// 备份列表响应
export interface BackupListResponse {
    items: Backup[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 创建备份请求
export interface CreateBackupRequest {
    instanceId: string;
    name: string;
    type: string;
    retention: number;
}

// 恢复备份请求
export interface RestoreBackupRequest {
    instanceId: string;
}

// 获取备份列表
export const getBackups = (params?: BackupQueryParams): Promise<BackupListResponse> => {
    return request.get('/backups', { params });
};

// 创建备份
export const createBackup = (data: CreateBackupRequest): Promise<Backup> => {
    return request.post('/backups', data);
};

// 恢复备份
export const restoreBackup = (id: string, data: RestoreBackupRequest): Promise<{ taskId: string; status: string }> => {
    return request.post(`/backups/${id}/restore`, data);
};

// 删除备份
export const deleteBackup = (id: string): Promise<void> => {
    return request.delete(`/backups/${id}`);
};

// 下载备份
export const downloadBackup = (id: string): void => {
    // 构建下载链接并打开新窗口
    const token = localStorage.getItem('token');
    // 注意：这里假设后端API前缀是 /api/v1，如果配置不同需调整
    const downloadUrl = `/api/v1/backups/${id}/download?token=${token}`;
    window.open(downloadUrl, '_blank');
};

// 备份策略
export interface BackupPolicy {
    id: string;
    name: string;
    instanceId: string;
    instanceName: string;
    schedule: string;
    type: string;
    retention: string;
    enabled: boolean;
    lastRun: string;
    nextRun: string;
    created: string;
}

// 创建备份策略请求
export interface CreateBackupPolicyRequest {
    name: string;
    schedule: string;
    type: string;
    retentionDays: number;
    enabled: boolean;
}

// 更新备份策略请求
export interface UpdateBackupPolicyRequest {
    name?: string;
    schedule?: string;
    retentionDays?: number;
    enabled?: boolean;
}

// 获取备份策略列表
export const getBackupPolicies = (instanceId: string): Promise<BackupPolicy[]> => {
    return request.get(`/instances/${instanceId}/backup-policies`);
};

// 创建备份策略
export const createBackupPolicy = (instanceId: string, data: CreateBackupPolicyRequest): Promise<BackupPolicy> => {
    return request.post(`/instances/${instanceId}/backup-policies`, data);
};

// 更新备份策略
export const updateBackupPolicy = (instanceId: string, policyId: string, data: UpdateBackupPolicyRequest): Promise<BackupPolicy> => {
    return request.put(`/instances/${instanceId}/backup-policies/${policyId}`, data);
};

// 删除备份策略
export const deleteBackupPolicy = (instanceId: string, policyId: string): Promise<void> => {
    return request.delete(`/instances/${instanceId}/backup-policies/${policyId}`);
};

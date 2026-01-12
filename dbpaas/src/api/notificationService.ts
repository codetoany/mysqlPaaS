import request from './request';

// 通知设置
export interface NotificationSettings {
    email: {
        enabled: boolean;
        recipients: string[];
        events: string[];
    };
    webhook: {
        enabled: boolean;
        url: string;
        events: string[];
        headers: Record<string, string>;
    };
    slack: {
        enabled: boolean;
        webhookUrl: string;
        channel: string;
        events: string[];
    };
}

// 更新通知设置请求
export interface UpdateNotificationSettingsRequest {
    email?: Partial<NotificationSettings['email']>;
    webhook?: Partial<NotificationSettings['webhook']>;
    slack?: Partial<NotificationSettings['slack']>;
}

// 通知历史
export interface NotificationHistory {
    id: string;
    type: string;
    channel: string;
    recipient: string;
    subject: string;
    message: string;
    status: string;
    sentAt: string;
    error?: string;
}

// 通知历史查询参数
export interface NotificationHistoryQueryParams {
    type?: string;
    channel?: string;
    status?: string;
    startTime?: string;
    endTime?: string;
    page?: number;
    size?: number;
}

// 通知历史列表响应
export interface NotificationHistoryListResponse {
    items: NotificationHistory[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 获取通知设置
export const getNotificationSettings = (): Promise<NotificationSettings> => {
    return request.get('/notifications/settings');
};

// 更新通知设置
export const updateNotificationSettings = (data: UpdateNotificationSettingsRequest): Promise<NotificationSettings> => {
    return request.put('/notifications/settings', data);
};

// 获取通知历史
export const getNotificationHistory = (params?: NotificationHistoryQueryParams): Promise<NotificationHistoryListResponse> => {
    return request.get('/notifications/history', { params });
};

// 标记所有通知为已读
export const markAllNotificationsRead = (): Promise<{ message: string }> => {
    return request.post('/notifications/mark-all-read');
};

// 清空所有通知
export const clearNotifications = (): Promise<{ message: string }> => {
    return request.delete('/notifications');
};

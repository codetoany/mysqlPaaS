import request from './request';

// 系统配置
export interface SystemConfig {
    smtp: {
        enabled: boolean;
        host: string;
        port: number;
        username: string;
        password: string;
        from: string;
    };
    backup: {
        autoBackupEnabled: boolean;
        backupRetentionDays: number;
        backupSchedule: string;
    };
    monitoring: {
        alertEnabled: boolean;
        metricsRetentionDays: number;
        samplingInterval: number;
    };
    security: {
        passwordMinLength: number;
        passwordComplexity: boolean;
        sessionTimeout: number;
        maxLoginAttempts: number;
    };
    general: {
        siteName: string;
        timezone: string;
        language: string;
    };
}

// 更新系统配置请求
export interface UpdateSystemConfigRequest {
    smtp?: Partial<SystemConfig['smtp']>;
    backup?: Partial<SystemConfig['backup']>;
    monitoring?: Partial<SystemConfig['monitoring']>;
    security?: Partial<SystemConfig['security']>;
    general?: Partial<SystemConfig['general']>;
}

// 获取系统配置（需要管理员权限）
export const getSystemConfig = (): Promise<SystemConfig> => {
    return request.get('/system/config');
};

// 更新系统配置（需要管理员权限）
export const updateSystemConfig = (data: UpdateSystemConfigRequest): Promise<SystemConfig> => {
    return request.put('/system/config', data);
};

// 公开配置接口（无需认证）
export interface PublicConfig {
    siteName: string;
    description: string;
    logoUrl: string;
    allowRegistration: boolean;
}

// 获取公开配置（无需认证）
export const getPublicConfig = (): Promise<PublicConfig> => {
    return request.get('/public/config');
};

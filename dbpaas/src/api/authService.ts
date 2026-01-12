import request from './request';

// 登录请求参数
export interface LoginRequest {
    username: string;
    password: string;
}

// 登录响应
export interface LoginResponse {
    token: string;
    user: UserInfo;
}

// 用户信息
export interface UserInfo {
    id: string;
    username: string;
    name: string;
    email?: string;
    role: string;
    groupId?: string;
    groupName?: string;
    status?: string;
}

// 用户登录
export const login = (data: LoginRequest): Promise<LoginResponse> => {
    return request.post('/auth/login', data);
};

// 用户登出
export const logout = (): Promise<void> => {
    return request.post('/auth/logout');
};

// 获取当前用户信息
export const getCurrentUser = (): Promise<UserInfo> => {
    return request.get('/auth/me');
};

import request from './request';

// 用户列表查询参数
export interface UserQueryParams {
    search?: string;
    page?: number;
    size?: number;
}

// 用户信息
export interface User {
    id: string;
    username: string;
    name: string;
    email: string;
    role: string;
    group?: string;
    groupId?: string;
    groupName?: string;
    status: string;
    created: string;
    lastLogin?: string;
}

// 用户列表响应
export interface UserListResponse {
    items: User[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 创建用户请求
export interface CreateUserRequest {
    username: string;
    name: string;
    email: string;
    password: string;
    role: string;
    groupId: string;
}

// 获取用户列表（需要管理员权限）
export const getUsers = (params?: UserQueryParams): Promise<UserListResponse> => {
    return request.get('/users', { params });
};

// 创建用户（需要管理员权限）
export const createUser = (data: CreateUserRequest): Promise<User> => {
    return request.post('/users', data);
};

// 更新用户（需要管理员权限）
export const updateUser = (id: string, data: Partial<CreateUserRequest> & { status?: string }): Promise<User> => {
    return request.put(`/users/${id}`, data);
};

// 删除用户（需要管理员权限）
export const deleteUser = (id: string): Promise<void> => {
    return request.delete(`/users/${id}`);
};

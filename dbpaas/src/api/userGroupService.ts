import request from './request';
import { UserRole } from '../contexts/authContext';

// 接口定义
export interface User {
    id: string;
    username: string;
    name: string;
    email: string;
    role: UserRole;
    group?: Group;
    groupId?: string;
    status: 'active' | 'inactive';
    created: string; // ISO string
    lastLogin?: string;
}

export interface Group {
    id: string;
    name: string;
    description: string;
    instances: number;
    members: number;
    storage: string; // "Used/Total" or just "Total" depending on context, backend sends "0GB" currently
    status: 'active' | 'inactive';
    created: string;
    maxInstances?: number;
    maxStorage?: number;
}

export interface CreateUserRequest {
    username: string;
    name: string;
    email: string;
    password?: string;
    role: string;
    groupId?: string;
}

export interface UpdateUserRequest {
    name?: string;
    email?: string;
    password?: string;
    role?: string;
    groupId?: string;
    status?: string;
}

export interface CreateGroupRequest {
    name: string;
    description?: string;
    maxInstances: number;
    maxStorage: number;
}

export interface UpdateGroupRequest {
    name?: string;
    description?: string;
    maxInstances?: number;
    maxStorage?: number;
    status?: string;
}

export interface PageResult<T> {
    items: T[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// User APIs
export const getUsers = (page = 1, size = 10, search = '') => {
    return request.get<PageResult<User>>('/users', { params: { page, size, search } });
};

export const createUser = (data: CreateUserRequest) => {
    return request.post<User>('/users', data);
};

export const updateUser = (id: string, data: UpdateUserRequest) => {
    return request.put<User>(`/users/${id}`, data);
};

export const deleteUser = (id: string) => {
    return request.delete(`/users/${id}`);
};

// Group APIs
export const getGroups = () => {
    return request.get<{ items: Group[], total: number }>('/groups');
};

export const createGroup = (data: CreateGroupRequest) => {
    return request.post<Group>('/groups', data);
};

export const updateGroup = (id: string, data: UpdateGroupRequest) => {
    return request.put<Group>(`/groups/${id}`, data);
};

export const deleteGroup = (id: string) => {
    return request.delete(`/groups/${id}`);
};

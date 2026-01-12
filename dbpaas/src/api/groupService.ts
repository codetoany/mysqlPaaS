import request from './request';

// 组信息
export interface Group {
    id: string;
    name: string;
    description: string;
    instances: number;
    members: number;
    storage: string;
    status: string;
    created: string;
}

// 组列表响应
export interface GroupListResponse {
    items: Group[];
    total: number;
}

// 创建组请求
export interface CreateGroupRequest {
    name: string;
    description: string;
    maxInstances: number;
    maxStorage: number;
}

// 组资源使用情况
export interface GroupResourceMetrics {
    time: string;
    cpu: number;
    memory: number;
    storage: number;
    instances: number;
}

// 组资源响应
export interface GroupResourceResponse {
    groupId: string;
    groupName: string;
    metrics: GroupResourceMetrics[];
    totalStorageUsed: string;
    totalInstances: number;
    storageUsageRate: number;
    instanceUsageRate: number;
}

// 组资源查询参数
export interface GroupResourceQueryParams {
    startTime?: string;
    endTime?: string;
    granularity?: string;
}

// 组资源分析数据
export interface GroupResourceAnalysisItem {
    groupId: string;
    groupName: string;
    cpuUsage: number;
    memoryUsage: number;
    storageUsage: number;
    instanceCount: number;
}

// 组资源分析响应
export interface GroupResourceAnalysisResponse {
    groups: GroupResourceAnalysisItem[];
    totalGroups: number;
    totalInstances: number;
    totalStorageUsed: string;
    totalStorageQuota: string;
}

// 组资源分布数据
export interface GroupResourceDistributionItem {
    groupId: string;
    groupName: string;
    storageUsed: string;
    percentage: number;
}

// 组资源分布响应
export interface GroupResourceDistributionResponse {
    storageDistribution: GroupResourceDistributionItem[];
    instanceDistribution: GroupResourceDistributionItem[];
}

// 获取组列表（需要管理员权限）
export const getGroups = (): Promise<GroupListResponse> => {
    return request.get('/groups');
};

// 创建组（需要管理员权限）
export const createGroup = (data: CreateGroupRequest): Promise<Group> => {
    return request.post('/groups', data);
};

// 获取组资源使用情况
export const getGroupResources = (id: string, params?: GroupResourceQueryParams): Promise<GroupResourceResponse> => {
    return request.get(`/groups/${id}/resources`, { params });
};

// 获取所有组资源分析（需要管理员权限）
export const getGroupsResourcesAnalysis = (params?: {
    metric?: string;
    startTime?: string;
    endTime?: string;
}): Promise<GroupResourceAnalysisResponse> => {
    return request.get('/groups/resources/analysis', { params });
};

// 获取组资源分布统计（需要管理员权限）
export const getGroupsResourcesDistribution = (params?: {
    type?: string;
}): Promise<GroupResourceDistributionResponse> => {
    return request.get('/groups/resources/distribution', { params });
};

// 更新组（需要管理员权限）
export const updateGroup = (id: string, data: Partial<CreateGroupRequest> & { status?: string }): Promise<Group> => {
    return request.put(`/groups/${id}`, data);
};

// 删除组（需要管理员权限）
export const deleteGroup = (id: string): Promise<void> => {
    return request.delete(`/groups/${id}`);
};

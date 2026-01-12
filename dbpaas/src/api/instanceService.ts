import request from './request';

// 实例列表查询参数
export interface InstanceQueryParams {
  search?: string;
  page?: number;
  size?: number;
  status?: string;
}

export interface InstanceConfigurationItem {
  name: string;
  current: string;
  default: string;
  description: string;
  mode: string;
  category: string;
}

// 实例信息接口
export interface Instance {
  id: string;
  name: string;
  status: string;
  version: string;
  storage: string;
  created: string;
  creator?: string; // Optional in list
  type?: string;    // Added for list view
  masterId?: string; // 如果是从库，指向主库ID
  role?: string;     // master 或 slave
  connection?: {
    host: string;
    port: string;
    database: string;
    username: string;
  };
  configuration?: {
    cpu: number;
    memory: number;
    storage: string;
    databaseVersion: string;
  };
  deployment?: {
    mode: string;
    role: string;
    replicationStatus: string;
    createdAt: string;
  };
}

// 创建实例参数
export interface CreateInstanceParams {
  name: string;
  type: string;
  version: string;
  storage: number; // bytes
  cpu: number;
  memory: number; // GB
  rootPassword?: string;
  charset?: string;
  collation?: string;
  // 主备模式下的备库配置（可选，不填则使用主库配置）
  slaveCpu?: number;
  slaveMemory?: number;
  slaveStorage?: number;
}

// 实例性能指标
export interface InstanceMetrics {
  instanceId: string;
  instanceName: string;
  metrics: Array<{
    time: string;
    cpu: number;
    memory: number;
    connections: number;
    qps: number;
  }>;
}

// 实例实时性能
export interface InstanceRealtimeMetrics {
  cpuUsage: number;
  memoryUsage: number;
  connections: number;
  diskUsage: number;
  replicationLag: number;
  status: string;
}

// 获取实例列表
export const getInstances = (params?: InstanceQueryParams) => {
  return request.get<{ items: Instance[]; total: number }>('/instances', { params });
};

// 获取实例详情
export const getInstanceDetail = (id: string) => {
  // 添加日志以便调试
  console.log(`正在请求实例详情，ID: ${id}`);
  return request.get<Instance>(`/instances/${id}`);
};

// 创建实例
export const createInstance = (data: CreateInstanceParams) => {
  return request.post<Instance>('/instances', data);
};

// 删除实例
export const deleteInstance = (id: string) => {
  return request.delete(`/instances/${id}`);
};

// 获取实例监控指标
export const getInstanceMetrics = (
  id: string,
  params?: {
    metric?: string;
    startTime?: string;
    endTime?: string;
    granularity?: string;
  }
) => {
  return request.get(`/monitoring/instances/${id}`, { params });
};

// 获取实例实时性能指标
export const getInstanceRealtimeMetrics = (id: string) => {
  return request.get(`/monitoring/instances/${id}/realtime`);
};

// 实例操作
export const instanceAction = (id: string, action: string) => {
  return request.post(`/instances/${id}/action`, { action });
};

// 获取实例配置
export const getInstanceConfigurations = (id: string, params?: { page?: number; size?: number; search?: string; category?: string }) => {
  return request.get<{ items: InstanceConfigurationItem[]; total: number }>(`/instances/${id}/configurations`, { params });
};

// 更新实例配置
export const updateInstanceConfigurations = (id: string, configs: Record<string, string>) => {
  return request.put(`/instances/${id}/configurations`, { configs });
};


// 扩缩容相关接口

// 规格信息
export interface ScaleInfo {
  id: string;
  name: string;
  type: string;
  status: string;
  cpu: number;
  memory: number;
  storage: string;
  storageBytes: number;
  isMaster: boolean;
  slaves?: Array<{
    id: string;
    name: string;
    cpu: number;
    memory: number;
    storage: string;
  }>;
}

// 获取实例规格信息
export const getScaleInfo = (id: string) => {
  return request.get<ScaleInfo>(`/instances/${id}/scale`);
};

// 升级规格（CPU/内存）
export const scaleSpec = (id: string, data: { cpu: number; memory: number }) => {
  return request.put(`/instances/${id}/scale/spec`, data);
};

// 存储扩容
export const scaleStorage = (id: string, data: { storage: number }) => {
  return request.put(`/instances/${id}/scale/storage`, data);
};

// 集群整体升级
export const scaleCluster = (id: string, data: { cpu?: number; memory?: number; storage?: number }) => {
  return request.put(`/instances/${id}/scale/cluster`, data);
};

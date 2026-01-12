import request from './request';

// 监控指标数据点
export interface MetricDataPoint {
    time: string;
    cpu: number;
    memory: number;
    connections: number;
    qps: number;
}

// 实例监控指标
export interface InstanceMetrics {
    instanceId: string;
    instanceName: string;
    metrics: MetricDataPoint[];
}

// 实例实时性能指标
export interface InstanceRealtimeMetrics {
    cpuUsage: number;
    memoryUsage: number;
    connections: number;
    diskUsage: number;
    replicationLag: number;
    status: string;
}

// 监控查询参数
export interface MonitoringQueryParams {
    metric?: string;
    startTime?: string;
    endTime?: string;
    granularity?: string;
}

// 获取实例监控指标
export const getInstanceMetrics = (id: string, params?: MonitoringQueryParams): Promise<InstanceMetrics> => {
    return request.get(`/monitoring/instances/${id}`, { params });
};

// 获取实例实时性能指标
export const getInstanceRealtimeMetrics = (id: string): Promise<InstanceRealtimeMetrics> => {
    return request.get(`/monitoring/instances/${id}/realtime`);
};

// 获取全局监控指标
export const getGlobalMetrics = (): Promise<any> => {
    return request.get('/monitoring/global');
};

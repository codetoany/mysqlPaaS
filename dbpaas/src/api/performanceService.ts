import request from './request';

// 慢查询
export interface SlowQuery {
    id: string;
    instanceId: string;
    instanceName: string;
    sql: string;
    database: string;
    executionTime: number;
    rowsExamined: number;
    rowsSent: number;
    lockTime: number;
    timestamp: string;
    user: string;
}

// 慢查询查询参数
export interface SlowQueryParams {
    instanceId?: string;
    minExecutionTime?: number;
    startTime?: string;
    endTime?: string;
    page?: number;
    size?: number;
}

// 慢查询列表响应
export interface SlowQueryListResponse {
    items: SlowQuery[];
    total: number;
    page: number;
    size: number;
    pages: number;
    avgExecutionTime: number;
    maxExecutionTime: number;
}

// 查询性能趋势数据点
export interface QueryTrendDataPoint {
    time: string;
    totalQueries: number;
    slowQueries: number;
    avgExecutionTime: number;
    maxExecutionTime: number;
}

// 查询性能趋势参数
export interface QueryTrendParams {
    instanceId?: string;
    startTime?: string;
    endTime?: string;
    granularity?: string;
}

// 查询性能趋势响应
export interface QueryTrendResponse {
    instanceId?: string;
    instanceName?: string;
    dataPoints: QueryTrendDataPoint[];
}

// 获取慢查询列表
export const getSlowQueries = (params?: SlowQueryParams): Promise<SlowQueryListResponse> => {
    return request.get('/performance/slow-queries', { params });
};

// 获取查询性能趋势
export const getQueryTrends = (params?: QueryTrendParams): Promise<QueryTrendResponse> => {
    return request.get('/performance/query-trends', { params });
};

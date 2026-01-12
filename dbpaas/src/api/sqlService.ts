import request from './request';

// SQL执行请求
export interface ExecuteSQLRequest {
    instanceId: string;
    sql: string;
    database?: string;
}

// SQL执行结果
export interface SQLExecutionResult {
    success: boolean;
    affectedRows?: number;
    insertId?: number;
    data?: any[];
    columns?: string[];
    error?: string;
    executionTime?: number;
}

// SQL历史记录
export interface SQLHistory {
    id: string;
    instanceId: string;
    instanceName: string;
    sql: string;
    database: string;
    status: string;
    executionTime: number;
    affectedRows?: number;
    createdAt: string;
    user: string;
}

// SQL历史查询参数
export interface SQLHistoryQueryParams {
    instanceId?: string;
    page?: number;
    size?: number;
    startTime?: string;
    endTime?: string;
}

// SQL历史列表响应
export interface SQLHistoryListResponse {
    items: SQLHistory[];
    total: number;
    page: number;
    size: number;
    pages: number;
}

// 数据库Schema
export interface DatabaseSchema {
    databases: {
        name: string;
        tables: {
            name: string;
            columns: {
                name: string;
                type: string;
                nullable: boolean;
                key: string;
                default: string;
                extra: string;
            }[];
        }[];
    }[];
}

// 执行SQL
export const executeSQL = async (data: ExecuteSQLRequest): Promise<SQLExecutionResult> => {
    try {
        const result: any = await request.post('/other/execute-sql', data);

        // 适配后端返回格式: 后端返回 time, 前端期望 executionTime
        // 后端没有 success 字段，如果没有错误就是成功
        return {
            success: true,
            affectedRows: result.affectedRows,
            insertId: result.insertId,
            data: result.data,
            columns: result.columns,
            executionTime: result.time, // 后端返回的是 time
        };
    } catch (error: any) {
        // 如果捕获到错误，返回失败响应
        return {
            success: false,
            error: error.message || '执行SQL失败',
        };
    }
};

// 获取SQL历史
export const getSQLHistory = (params?: SQLHistoryQueryParams): Promise<SQLHistoryListResponse> => {
    return request.get('/sql/history', { params });
};

// 获取数据库结构
export const getSchema = (instanceId: string): Promise<DatabaseSchema> => {
    return request.get(`/sql/schema/${instanceId}`);
};

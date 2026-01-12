import request from './request';

export interface SlowQueryItem {
  id: string;
  sqlText: string;
  sqlDigest: string;
  execCount: number;
  avgTime: number;
  maxTime: number;
  totalTime: number;
  avgRowsSent: number;
  avgRowsExam: number;
  firstSeen: string;
  lastSeen: string;
  databaseName: string;
}

export interface SlowQueryDetail extends SlowQueryItem {
  fullSql: string;
  exampleSql: string;
  tableList: string[];
  suggestions: string[];
}

export interface SlowQueryResponse {
  items: SlowQueryItem[];
  total: number;
  page: number;
  size: number;
  message?: string;
}

// 获取慢查询列表
export const getSlowQueries = async (
  instanceId: string,
  params?: {
    page?: number;
    size?: number;
    timeRange?: 'today' | '7d' | '30d';
    orderBy?: 'totalTime' | 'avgTime' | 'execCount';
  }
): Promise<SlowQueryResponse> => {
  const response = await request.get(`/instances/${instanceId}/slow-queries`, { params });
  return response.data || { items: [], total: 0, page: 1, size: 10 };
};

// 获取慢查询详情
export const getSlowQueryDetail = async (
  instanceId: string,
  queryId: string
): Promise<SlowQueryDetail> => {
  const response = await request.get(`/instances/${instanceId}/slow-queries/${queryId}`);
  return response.data;
};

import request from './request';

// 仪表盘概览数据
export interface DashboardOverview {
  totalInstances: number;
  activeInstances: number;
  totalStorage: string;
  totalStorageBytes: number;
  totalUsers: number;
  totalGroups: number;
  pendingAlerts: number;
  instanceGrowthRate: number;
  userGrowthRate: number;
  groupGrowthRate: number;
  storageGrowthRate: number;
}

// 资源趋势数据
export interface ResourceTrend {
  metric: string;
  period: string;
  dataPoints: Array<{
    time: string;
    value: number;
  }>;
}

// 告警信息
export interface AlertItem {
  id: string;
  title: string;
  severity: string;
  instance: string;
  time: string;
  status: string;
}

// 活动日志
export interface ActivityItem {
  id: string;
  user: string;
  action: string;
  resource: string;
  resourceType: string;
  time: string;
  status: string;
}

// 用户仪表盘数据
export interface UserDashboardData {
  myInstances: number;
  myStorageUsage: string;
  myRecentActivities: Array<{
    id: string;
    action: string;
    resource: string;
    time: string;
  }>;
  myAlerts: number;
  myPendingTasks: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  status: string;
  createdAt: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  page: number;
  size: number;
  unreadCount: number;
}

// 获取仪表盘概览
export const getDashboardOverview = () => {
  return request.get('/dashboard/overview');
};

// 系统资源信息
export interface SystemResources {
  totalCPU: number;
  totalMemory: number;
  totalStorage: number;
  totalStorageGB: number;
  usedStorage: number;
  usedStorageGB: number;
  cpuUsage: number;
  memoryUsage: number;
  storageUsage: number;
  instanceCount: number;
}

// 获取系统整体资源使用情况
export const getSystemResources = (): Promise<SystemResources> => {
  return request.get('/dashboard/system-resources');
};

// 获取资源趋势
export const getResourceTrends = (params?: {
  metric?: string;
  period?: string;
  limit?: number;
}) => {
  return request.get('/dashboard/resource-trends', { params });
};

// 获取最近告警
export const getRecentAlerts = (params?: {
  limit?: number;
  severity?: string;
}) => {
  return request.get('/dashboard/recent-alerts', { params });
};

// 获取最近活动
export const getRecentActivities = (params?: {
  limit?: number;
  type?: string;
}) => {
  return request.get('/dashboard/recent-activities', { params });
};

// 获取用户仪表盘数据
export const getUserDashboardData = () => {
  return request.get('/dashboard/user-data');
};

// 获取通知历史
export const getNotifications = (params?: { page?: number; size?: number }) => {
  return request.get<NotificationListResponse>('/notifications/history', { params });
};
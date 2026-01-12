import request from './request';

// ==================== 类型定义 ====================

// 前置检查项
export interface PrerequisiteCheck {
  name: string;
  passed: boolean;
  message: string;
  autoFix?: boolean;
}

// 前置检查结果
export interface PrerequisiteResult {
  canUpgrade: boolean;
  checks: PrerequisiteCheck[];
}

// 升级配置
export interface UpgradeConfig {
  slaveCpu: number;
  slaveMemory: number;    // MB
  slaveStorage: number;   // bytes
  slaveReadOnly: boolean;
  slaveName?: string;
}

// 升级请求参数
export interface UpgradeRequest {
  slaveCpu: number;
  slaveMemory: number;    // MB
  slaveStorage: number;   // bytes
  slaveReadOnly: boolean;
}

// 升级步骤
export interface UpgradeStep {
  id: string;
  taskId: string;
  stepNum: number;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  message?: string;
  startedAt?: string;
  endedAt?: string;
}

// 升级任务
export interface UpgradeTask {
  id: string;
  masterId: string;
  slaveId?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'rolled_back';
  currentStep: number;
  totalSteps: number;
  progress: number;
  errorMessage?: string;
  config: UpgradeConfig;
  createdBy: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  steps?: UpgradeStep[];
  master?: {
    id: string;
    name: string;
  };
  slave?: {
    id: string;
    name: string;
  };
}

// 复制状态
export interface ReplicationStatus {
  slaveIORunning: boolean;
  slaveSQLRunning: boolean;
  secondsBehindMaster?: number;
  lastError?: string;
  lastCheckedAt?: string;
  status: 'normal' | 'lagging' | 'broken';
}

// ==================== API 函数 ====================

/**
 * 检查升级前置条件
 * @param instanceId 实例ID
 */
export const checkUpgradePrerequisites = (instanceId: string) => {
  return request.get<PrerequisiteResult>(`/instances/${instanceId}/upgrade/check`);
};

/**
 * 发起升级（单机转主从）
 * @param instanceId 实例ID
 * @param config 升级配置
 */
export const startUpgrade = (instanceId: string, config: UpgradeRequest) => {
  return request.post<UpgradeTask>(`/instances/${instanceId}/upgrade`, config);
};

/**
 * 获取升级任务列表
 * @param instanceId 可选，按实例ID过滤
 */
export const getUpgradeTasks = (instanceId?: string) => {
  const params = instanceId ? { instanceId } : undefined;
  return request.get<UpgradeTask[]>('/upgrade/tasks', { params });
};

/**
 * 获取升级任务详情
 * @param taskId 任务ID
 */
export const getUpgradeTask = (taskId: string) => {
  return request.get<UpgradeTask>(`/upgrade/tasks/${taskId}`);
};

/**
 * 取消升级任务
 * @param taskId 任务ID
 */
export const cancelUpgradeTask = (taskId: string) => {
  return request.post<{ message: string }>(`/upgrade/tasks/${taskId}/cancel`);
};

/**
 * 获取复制状态
 * @param instanceId 从库实例ID
 */
export const getReplicationStatus = (instanceId: string) => {
  return request.get<ReplicationStatus>(`/instances/${instanceId}/replication/status`);
};

/**
 * 暂停复制
 * @param instanceId 从库实例ID
 */
export const pauseReplication = (instanceId: string) => {
  return request.post<{ message: string }>(`/instances/${instanceId}/replication/pause`);
};

/**
 * 恢复复制
 * @param instanceId 从库实例ID
 */
export const resumeReplication = (instanceId: string) => {
  return request.post<{ message: string }>(`/instances/${instanceId}/replication/resume`);
};

/**
 * 重新同步
 * @param instanceId 从库实例ID
 */
export const resyncReplication = (instanceId: string) => {
  return request.post<{ message: string }>(`/instances/${instanceId}/replication/resync`);
};

/**
 * 解除主从关系
 * @param instanceId 从库实例ID
 */
export const detachSlave = (instanceId: string) => {
  return request.post<{ message: string }>(`/instances/${instanceId}/replication/detach`);
};

// 复制关系
export interface ReplicationRelation {
  id: string;
  masterId: string;
  slaveId: string;
  status: string;
  delay?: number;
}

/**
 * 获取所有复制关系
 */
export const getReplicationRelations = () => {
  return request.get<ReplicationRelation[]>('/replication/relations');
};

// ==================== 辅助函数 ====================

/**
 * 获取升级状态的显示文本
 */
export const getUpgradeStatusText = (status: UpgradeTask['status']): string => {
  const statusMap: Record<UpgradeTask['status'], string> = {
    pending: '等待中',
    running: '执行中',
    completed: '已完成',
    failed: '失败',
    rolled_back: '已回滚',
  };
  return statusMap[status] || status;
};

/**
 * 获取升级状态的颜色
 */
export const getUpgradeStatusColor = (status: UpgradeTask['status']): string => {
  const colorMap: Record<UpgradeTask['status'], string> = {
    pending: 'text-gray-500',
    running: 'text-blue-500',
    completed: 'text-green-500',
    failed: 'text-red-500',
    rolled_back: 'text-orange-500',
  };
  return colorMap[status] || 'text-gray-500';
};

/**
 * 获取步骤状态的显示文本
 */
export const getStepStatusText = (status: UpgradeStep['status']): string => {
  const statusMap: Record<UpgradeStep['status'], string> = {
    pending: '等待中',
    running: '执行中',
    completed: '已完成',
    failed: '失败',
    skipped: '已跳过',
  };
  return statusMap[status] || status;
};

/**
 * 获取复制状态的显示文本
 */
export const getReplicationStatusText = (status: ReplicationStatus['status']): string => {
  const statusMap: Record<ReplicationStatus['status'], string> = {
    normal: '正常',
    lagging: '延迟',
    broken: '断开',
  };
  return statusMap[status] || status;
};

/**
 * 获取复制状态的颜色
 */
export const getReplicationStatusColor = (status: ReplicationStatus['status']): string => {
  const colorMap: Record<ReplicationStatus['status'], string> = {
    normal: 'text-green-500',
    lagging: 'text-yellow-500',
    broken: 'text-red-500',
  };
  return colorMap[status] || 'text-gray-500';
};

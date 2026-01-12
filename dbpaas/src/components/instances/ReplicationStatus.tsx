import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  getReplicationStatus,
  pauseReplication,
  resumeReplication,
  resyncReplication,
  detachSlave,
  ReplicationStatus as ReplicationStatusType,
  getReplicationStatusText,
  getReplicationStatusColor,
} from '@/api/upgradeService';

interface ReplicationStatusProps {
  instanceId: string;
  instanceName: string;
  isSlave: boolean;
  onDetach?: () => void;
}

export default function ReplicationStatus({
  instanceId,
  instanceName,
  isSlave,
  onDetach,
}: ReplicationStatusProps) {
  const [status, setStatus] = useState<ReplicationStatusType | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // 获取复制状态
  const fetchStatus = async () => {
    if (!isSlave) return;
    
    try {
      const data = await getReplicationStatus(instanceId);
      setStatus(data);
    } catch (error) {
      console.error('Failed to fetch replication status:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    // 每30秒刷新一次状态
    const interval = setInterval(fetchStatus, 30000);
    return () => clearInterval(interval);
  }, [instanceId, isSlave]);

  // 暂停复制
  const handlePause = async () => {
    setActionLoading('pause');
    try {
      await pauseReplication(instanceId);
      toast.success('复制已暂停');
      fetchStatus();
    } catch (error) {
      toast.error('暂停复制失败');
    } finally {
      setActionLoading(null);
    }
  };

  // 恢复复制
  const handleResume = async () => {
    setActionLoading('resume');
    try {
      await resumeReplication(instanceId);
      toast.success('复制已恢复');
      fetchStatus();
    } catch (error) {
      toast.error('恢复复制失败');
    } finally {
      setActionLoading(null);
    }
  };

  // 重新同步
  const handleResync = async () => {
    if (!window.confirm('重新同步将重新导入主库数据，期间从库不可用。确定要继续吗？')) {
      return;
    }
    
    setActionLoading('resync');
    try {
      await resyncReplication(instanceId);
      toast.success('重新同步已启动');
      fetchStatus();
    } catch (error) {
      toast.error('重新同步失败');
    } finally {
      setActionLoading(null);
    }
  };

  // 解除主从关系
  const handleDetach = async () => {
    if (!window.confirm('解除主从关系后，此实例将变为独立实例。确定要继续吗？')) {
      return;
    }
    
    setActionLoading('detach');
    try {
      await detachSlave(instanceId);
      toast.success('主从关系已解除');
      onDetach?.();
    } catch (error) {
      toast.error('解除主从关系失败');
    } finally {
      setActionLoading(null);
    }
  };

  if (!isSlave) {
    return null;
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center py-4">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      </div>
    );
  }

  const getStatusBadgeClass = (statusType: ReplicationStatusType['status']) => {
    switch (statusType) {
      case 'normal':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'lagging':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
      case 'broken':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">复制状态</h3>
        {status && (
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadgeClass(status.status)}`}>
            {getReplicationStatusText(status.status)}
          </span>
        )}
      </div>

      {status ? (
        <>
          {/* 状态详情 */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">IO 线程</p>
              <p className={`font-medium ${status.slaveIORunning ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {status.slaveIORunning ? '运行中' : '已停止'}
              </p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">SQL 线程</p>
              <p className={`font-medium ${status.slaveSQLRunning ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {status.slaveSQLRunning ? '运行中' : '已停止'}
              </p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">复制延迟</p>
              <p className={`font-medium ${
                status.secondsBehindMaster === 0 ? 'text-green-600 dark:text-green-400' :
                status.secondsBehindMaster && status.secondsBehindMaster < 30 ? 'text-yellow-600 dark:text-yellow-400' :
                'text-red-600 dark:text-red-400'
              }`}>
                {status.secondsBehindMaster !== undefined ? `${status.secondsBehindMaster} 秒` : '未知'}
              </p>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">最后检查</p>
              <p className="font-medium text-gray-900 dark:text-white text-sm">
                {status.lastCheckedAt || '未知'}
              </p>
            </div>
          </div>

          {/* 错误信息 */}
          {status.lastError && (
            <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
              <p className="text-sm text-red-800 dark:text-red-200">
                <i className="fa-solid fa-exclamation-circle mr-2"></i>
                {status.lastError}
              </p>
            </div>
          )}

          {/* 操作按钮 */}
          <div className="flex flex-wrap gap-2">
            {status.slaveIORunning && status.slaveSQLRunning ? (
              <button
                onClick={handlePause}
                disabled={actionLoading !== null}
                className="px-4 py-2 text-sm font-medium text-yellow-700 bg-yellow-100 rounded-lg hover:bg-yellow-200 disabled:opacity-50"
              >
                {actionLoading === 'pause' ? (
                  <><i className="fa-solid fa-spinner fa-spin mr-2"></i>暂停中...</>
                ) : (
                  <><i className="fa-solid fa-pause mr-2"></i>暂停复制</>
                )}
              </button>
            ) : (
              <button
                onClick={handleResume}
                disabled={actionLoading !== null}
                className="px-4 py-2 text-sm font-medium text-green-700 bg-green-100 rounded-lg hover:bg-green-200 disabled:opacity-50"
              >
                {actionLoading === 'resume' ? (
                  <><i className="fa-solid fa-spinner fa-spin mr-2"></i>恢复中...</>
                ) : (
                  <><i className="fa-solid fa-play mr-2"></i>恢复复制</>
                )}
              </button>
            )}

            <button
              onClick={handleResync}
              disabled={actionLoading !== null}
              className="px-4 py-2 text-sm font-medium text-blue-700 bg-blue-100 rounded-lg hover:bg-blue-200 disabled:opacity-50"
            >
              {actionLoading === 'resync' ? (
                <><i className="fa-solid fa-spinner fa-spin mr-2"></i>同步中...</>
              ) : (
                <><i className="fa-solid fa-sync mr-2"></i>重新同步</>
              )}
            </button>

            <button
              onClick={handleDetach}
              disabled={actionLoading !== null}
              className="px-4 py-2 text-sm font-medium text-red-700 bg-red-100 rounded-lg hover:bg-red-200 disabled:opacity-50"
            >
              {actionLoading === 'detach' ? (
                <><i className="fa-solid fa-spinner fa-spin mr-2"></i>解除中...</>
              ) : (
                <><i className="fa-solid fa-unlink mr-2"></i>解除关系</>
              )}
            </button>
          </div>
        </>
      ) : (
        <div className="text-center py-4 text-gray-500 dark:text-gray-400">
          无法获取复制状态
        </div>
      )}
    </div>
  );
}

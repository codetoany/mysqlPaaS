import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { getScaleInfo, scaleSpec, scaleStorage, scaleCluster, ScaleInfo } from '@/api/instanceService';

interface ScaleDialogProps {
  instanceId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type ScaleType = 'spec' | 'storage' | 'cluster';

// 格式化内存显示
const formatMemory = (memoryGB: number): string => {
  if (memoryGB >= 1) {
    return `${memoryGB} GB`;
  }
  return `${memoryGB * 1024} MB`;
};

export default function ScaleDialog({ instanceId, isOpen, onClose, onSuccess }: ScaleDialogProps) {
  const [scaleInfo, setScaleInfo] = useState<ScaleInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scaleType, setScaleType] = useState<ScaleType>('spec');
  
  // 规格升级表单 (内存单位: GB)
  const [cpu, setCpu] = useState(1);
  const [memory, setMemory] = useState(1);
  
  // 存储扩容表单
  const [storage, setStorage] = useState(10);
  
  // 集群升级表单
  const [clusterCpu, setClusterCpu] = useState(1);
  const [clusterMemory, setClusterMemory] = useState(1);
  const [clusterStorage, setClusterStorage] = useState(10);

  useEffect(() => {
    if (isOpen && instanceId) {
      fetchScaleInfo();
    }
  }, [isOpen, instanceId]);

  const fetchScaleInfo = async () => {
    setLoading(true);
    try {
      const data = await getScaleInfo(instanceId) as ScaleInfo;
      setScaleInfo(data);
      // 初始化表单值 (后端返回的 memory 单位是 GB)
      setCpu(data.cpu || 1);
      setMemory(data.memory || 1);
      setStorage(Math.ceil(data.storageBytes / (1024 * 1024 * 1024)) || 10);
      setClusterCpu(data.cpu || 1);
      setClusterMemory(data.memory || 1);
      setClusterStorage(Math.ceil(data.storageBytes / (1024 * 1024 * 1024)) || 10);
    } catch (error) {
      toast.error('获取实例信息失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!scaleInfo) return;
    
    setSubmitting(true);
    try {
      if (scaleType === 'spec') {
        if (cpu < scaleInfo.cpu) {
          toast.error('CPU不能降低');
          setSubmitting(false);
          return;
        }
        if (memory < scaleInfo.memory) {
          toast.error('内存不能降低');
          setSubmitting(false);
          return;
        }
        await scaleSpec(instanceId, { cpu, memory });
        toast.success('规格升级成功');
      } else if (scaleType === 'storage') {
        const storageBytes = storage * 1024 * 1024 * 1024;
        if (storageBytes <= scaleInfo.storageBytes) {
          toast.error('存储空间只能扩大');
          setSubmitting(false);
          return;
        }
        await scaleStorage(instanceId, { storage: storageBytes });
        toast.success('存储扩容成功');
      } else if (scaleType === 'cluster') {
        const clusterStorageBytes = clusterStorage * 1024 * 1024 * 1024;
        await scaleCluster(instanceId, {
          cpu: clusterCpu > scaleInfo.cpu ? clusterCpu : undefined,
          memory: clusterMemory > scaleInfo.memory ? clusterMemory : undefined,
          storage: clusterStorageBytes > scaleInfo.storageBytes ? clusterStorageBytes : undefined,
        });
        toast.success('集群升级成功');
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const cpuOptions = [1, 2, 4, 8, 16, 32];
  // 内存选项 (GB)
  const memoryOptions = [1, 2, 4, 8, 16, 32, 64];
  const storageOptions = [10, 20, 50, 100, 200, 500, 1000];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg mx-4">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            升级规格 / 扩容
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <i className="fa-solid fa-xmark text-xl"></i>
          </button>
        </div>

        {/* 内容 */}
        <div className="p-6">
          {loading ? (
            <div className="flex justify-center py-8">
              <i className="fa-solid fa-spinner fa-spin text-2xl text-blue-500"></i>
            </div>
          ) : scaleInfo ? (
            <>
              {/* 当前配置 */}
              <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">当前配置</h4>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">CPU</span>
                    <p className="font-medium text-gray-900 dark:text-white">{scaleInfo.cpu} 核</p>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">内存</span>
                    <p className="font-medium text-gray-900 dark:text-white">{formatMemory(scaleInfo.memory)}</p>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">存储</span>
                    <p className="font-medium text-gray-900 dark:text-white">{scaleInfo.storage}</p>
                  </div>
                </div>
                {scaleInfo.isMaster && scaleInfo.slaves && scaleInfo.slaves.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
                    <span className="text-xs text-blue-600 dark:text-blue-400">
                      <i className="fa-solid fa-info-circle mr-1"></i>
                      该实例为主库，有 {scaleInfo.slaves.length} 个从库
                    </span>
                  </div>
                )}
              </div>

              {/* 升级类型选择 */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  升级类型
                </label>
                <div className="flex space-x-2">
                  <button
                    onClick={() => setScaleType('spec')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                      scaleType === 'spec'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    <i className="fa-solid fa-microchip mr-2"></i>
                    规格升级
                  </button>
                  <button
                    onClick={() => setScaleType('storage')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                      scaleType === 'storage'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    <i className="fa-solid fa-hard-drive mr-2"></i>
                    存储扩容
                  </button>
                  {scaleInfo.isMaster && (
                    <button
                      onClick={() => setScaleType('cluster')}
                      className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                        scaleType === 'cluster'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      <i className="fa-solid fa-server mr-2"></i>
                      集群升级
                    </button>
                  )}
                </div>
              </div>

              {/* 规格升级表单 */}
              {scaleType === 'spec' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      CPU (核)
                    </label>
                    <select
                      value={cpu}
                      onChange={(e) => setCpu(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {cpuOptions.map((opt) => (
                        <option key={opt} value={opt} disabled={opt < scaleInfo.cpu}>
                          {opt} 核 {opt < scaleInfo.cpu ? '(不可降低)' : opt === scaleInfo.cpu ? '(当前)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      内存 (GB)
                    </label>
                    <select
                      value={memory}
                      onChange={(e) => setMemory(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {memoryOptions.map((opt) => (
                        <option key={opt} value={opt} disabled={opt < scaleInfo.memory}>
                          {opt} GB {opt < scaleInfo.memory ? '(不可降低)' : opt === scaleInfo.memory ? '(当前)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* 存储扩容表单 */}
              {scaleType === 'storage' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    存储空间 (GB)
                  </label>
                  <select
                    value={storage}
                    onChange={(e) => setStorage(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    {storageOptions.map((opt) => {
                      const currentGB = Math.ceil(scaleInfo.storageBytes / (1024 * 1024 * 1024));
                      return (
                        <option key={opt} value={opt} disabled={opt <= currentGB}>
                          {opt} GB {opt <= currentGB ? '(不可缩小)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    <i className="fa-solid fa-info-circle mr-1"></i>
                    存储空间只能扩大，不能缩小
                  </p>
                </div>
              )}

              {/* 集群升级表单 */}
              {scaleType === 'cluster' && (
                <div className="space-y-4">
                  <p className="text-sm text-blue-600 dark:text-blue-400 mb-4">
                    <i className="fa-solid fa-info-circle mr-1"></i>
                    集群升级将同时升级主库和所有从库
                  </p>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      CPU (核)
                    </label>
                    <select
                      value={clusterCpu}
                      onChange={(e) => setClusterCpu(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {cpuOptions.map((opt) => (
                        <option key={opt} value={opt} disabled={opt < scaleInfo.cpu}>
                          {opt} 核 {opt < scaleInfo.cpu ? '(不可降低)' : opt === scaleInfo.cpu ? '(当前)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      内存 (GB)
                    </label>
                    <select
                      value={clusterMemory}
                      onChange={(e) => setClusterMemory(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {memoryOptions.map((opt) => (
                        <option key={opt} value={opt} disabled={opt < scaleInfo.memory}>
                          {opt} GB {opt < scaleInfo.memory ? '(不可降低)' : opt === scaleInfo.memory ? '(当前)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      存储空间 (GB)
                    </label>
                    <select
                      value={clusterStorage}
                      onChange={(e) => setClusterStorage(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {storageOptions.map((opt) => {
                        const currentGB = Math.ceil(scaleInfo.storageBytes / (1024 * 1024 * 1024));
                        return (
                          <option key={opt} value={opt} disabled={opt <= currentGB}>
                            {opt} GB {opt <= currentGB ? '(不可缩小)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-8 text-gray-500">
              无法获取实例信息
            </div>
          )}
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end space-x-3 p-6 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || loading || !scaleInfo}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? (
              <>
                <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                处理中...
              </>
            ) : (
              '确认升级'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

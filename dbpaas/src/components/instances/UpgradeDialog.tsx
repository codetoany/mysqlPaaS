import { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import {
  checkUpgradePrerequisites,
  startUpgrade,
  getUpgradeTask,
  PrerequisiteResult,
  UpgradeRequest,
  UpgradeTask,
} from '@/api/upgradeService';

interface UpgradeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  instanceId: string;
  instanceName: string;
  masterCpu?: number;      // 主库CPU核数
  masterMemory?: number;   // 主库内存 (MB)
  masterStorage: number;   // bytes
  onSuccess?: () => void;
}

export default function UpgradeDialog({
  isOpen,
  onClose,
  instanceId,
  instanceName,
  masterCpu = 2,
  masterMemory = 2048,
  masterStorage,
  onSuccess,
}: UpgradeDialogProps) {
  const [step, setStep] = useState<'check' | 'config' | 'confirm' | 'progress'>('check');
  const [loading, setLoading] = useState(false);
  const [checkResult, setCheckResult] = useState<PrerequisiteResult | null>(null);
  const [config, setConfig] = useState<UpgradeRequest>({
    slaveCpu: masterCpu,
    slaveMemory: masterMemory,
    slaveStorage: masterStorage,
    slaveReadOnly: true,
  });
  const [upgradeTask, setUpgradeTask] = useState<UpgradeTask | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // 重置状态
  useEffect(() => {
    if (isOpen) {
      setStep('check');
      setCheckResult(null);
      setUpgradeTask(null);
      setConfig({
        slaveCpu: masterCpu,
        slaveMemory: masterMemory,
        slaveStorage: masterStorage,
        slaveReadOnly: true,
      });
      runPrerequisiteCheck();
    }
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [isOpen, masterStorage]);

  // 执行前置检查
  const runPrerequisiteCheck = async () => {
    setLoading(true);
    try {
      const result = await checkUpgradePrerequisites(instanceId);
      setCheckResult(result);
      if (result.canUpgrade) {
        setStep('config');
      }
    } catch (error) {
      toast.error('前置检查失败');
    } finally {
      setLoading(false);
    }
  };

  // 轮询任务状态
  const pollTaskStatus = async (taskId: string) => {
    try {
      const task = await getUpgradeTask(taskId) as UpgradeTask;
      setUpgradeTask(task);
      
      if (task.status === 'completed') {
        if (pollingRef.current) clearInterval(pollingRef.current);
        toast.success('升级成功！实例已升级为主从架构');
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1500);
      } else if (task.status === 'failed' || task.status === 'rolled_back') {
        if (pollingRef.current) clearInterval(pollingRef.current);
        toast.error(`升级失败: ${task.errorMessage || '未知错误'}`);
      }
    } catch (error) {
      console.error('获取任务状态失败', error);
    }
  };

  // 提交升级
  const handleSubmit = async () => {
    setLoading(true);
    try {
      const task = await startUpgrade(instanceId, config) as UpgradeTask;
      setUpgradeTask(task);
      setStep('progress');
      toast.success('升级任务已创建，正在执行...');
      
      // 开始轮询任务状态
      pollingRef.current = setInterval(() => pollTaskStatus(task.id), 2000);
    } catch (error) {
      toast.error('创建升级任务失败');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const formatStorage = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(0)} GB`;
  };

  const getStepStatusIcon = (stepStatus: string) => {
    switch (stepStatus) {
      case 'completed': return 'fa-check-circle text-green-500';
      case 'running': return 'fa-spinner fa-spin text-blue-500';
      case 'failed': return 'fa-times-circle text-red-500';
      default: return 'fa-circle text-gray-300';
    }
  };

  const stepNames = ['配置主库', '创建复制用户', '创建从库容器', '导出主库数据', '导入从库数据', '启动复制', '验证复制状态'];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center p-4">
        {/* 背景遮罩 */}
        <div
          className="fixed inset-0 bg-black bg-opacity-50 transition-opacity"
          onClick={onClose}
        />

        {/* 对话框 */}
        <div className="relative bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-lg w-full p-6">
          {/* 标题 */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              升级为主从架构
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-500"
            >
              <i className="fa-solid fa-times text-xl"></i>
            </button>
          </div>

          {/* 实例信息 */}
          <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <p className="text-sm text-gray-500 dark:text-gray-400">主库实例</p>
            <p className="font-medium text-gray-900 dark:text-white">{instanceName}</p>
          </div>

          {/* 步骤指示器 */}
          <div className="flex items-center mb-6">
            <div className={`flex items-center ${step === 'check' ? 'text-blue-600' : 'text-green-600'}`}>
              <span className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-medium">
                {step === 'check' ? '1' : <i className="fa-solid fa-check"></i>}
              </span>
              <span className="ml-2 text-sm font-medium">前置检查</span>
            </div>
            <div className="flex-1 h-0.5 mx-4 bg-gray-200 dark:bg-gray-600" />
            <div className={`flex items-center ${step === 'config' ? 'text-blue-600' : (step === 'confirm' || step === 'progress') ? 'text-green-600' : 'text-gray-400'}`}>
              <span className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-medium">
                {(step === 'confirm' || step === 'progress') ? <i className="fa-solid fa-check"></i> : '2'}
              </span>
              <span className="ml-2 text-sm font-medium">配置从库</span>
            </div>
            <div className="flex-1 h-0.5 mx-4 bg-gray-200 dark:bg-gray-600" />
            <div className={`flex items-center ${step === 'confirm' ? 'text-blue-600' : step === 'progress' ? 'text-green-600' : 'text-gray-400'}`}>
              <span className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-medium">
                {step === 'progress' ? <i className="fa-solid fa-check"></i> : '3'}
              </span>
              <span className="ml-2 text-sm font-medium">执行升级</span>
            </div>
          </div>

          {/* 内容区域 */}
          <div className="min-h-[200px]">
            {/* 前置检查步骤 */}
            {step === 'check' && (
              <div>
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500 mb-4"></div>
                    <p className="text-gray-500 dark:text-gray-400">正在检查升级条件...</p>
                  </div>
                ) : checkResult ? (
                  <div className="space-y-3">
                    {checkResult.checks.map((check, index) => (
                      <div
                        key={index}
                        className={`flex items-start p-3 rounded-lg ${
                          check.passed
                            ? 'bg-green-50 dark:bg-green-900/20'
                            : 'bg-red-50 dark:bg-red-900/20'
                        }`}
                      >
                        <i
                          className={`fa-solid ${
                            check.passed ? 'fa-check-circle text-green-500' : 'fa-times-circle text-red-500'
                          } mt-0.5 mr-3`}
                        ></i>
                        <div>
                          <p className={`font-medium ${check.passed ? 'text-green-800 dark:text-green-200' : 'text-red-800 dark:text-red-200'}`}>
                            {check.name}
                          </p>
                          <p className={`text-sm ${check.passed ? 'text-green-600 dark:text-green-300' : 'text-red-600 dark:text-red-300'}`}>
                            {check.message}
                          </p>
                          {check.autoFix && !check.passed && (
                            <p className="text-sm text-blue-600 dark:text-blue-400 mt-1">
                              <i className="fa-solid fa-info-circle mr-1"></i>
                              此项可在升级过程中自动修复
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                    {!checkResult.canUpgrade && (
                      <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                        <p className="text-yellow-800 dark:text-yellow-200">
                          <i className="fa-solid fa-exclamation-triangle mr-2"></i>
                          请先解决上述问题后再进行升级
                        </p>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}

            {/* 配置从库步骤 */}
            {step === 'config' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    CPU (核)
                  </label>
                  <select
                    value={config.slaveCpu}
                    onChange={(e) => setConfig({ ...config, slaveCpu: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    {[1, 2, 4, 8, 16].map((cpu) => (
                      <option key={cpu} value={cpu}>{cpu} 核</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    内存 (GB)
                  </label>
                  <select
                    value={config.slaveMemory}
                    onChange={(e) => setConfig({ ...config, slaveMemory: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    {[2048, 4096, 8192, 16384, 32768].map((mem) => (
                      <option key={mem} value={mem}>{mem / 1024} GB</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    存储 (GB)
                  </label>
                  <input
                    type="number"
                    value={config.slaveStorage / (1024 * 1024 * 1024)}
                    onChange={(e) => setConfig({ ...config, slaveStorage: parseInt(e.target.value) * 1024 * 1024 * 1024 })}
                    min={masterStorage / (1024 * 1024 * 1024)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    最小值: {formatStorage(masterStorage)} (与主库相同)
                  </p>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="slaveReadOnly"
                    checked={config.slaveReadOnly}
                    onChange={(e) => setConfig({ ...config, slaveReadOnly: e.target.checked })}
                    className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                  />
                  <label htmlFor="slaveReadOnly" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                    从库设为只读模式 (推荐)
                  </label>
                </div>
              </div>
            )}

            {/* 确认步骤 */}
            {step === 'confirm' && (
              <div className="space-y-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                  <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-3">升级配置确认</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">从库 CPU:</span>
                      <span className="font-medium text-gray-900 dark:text-white">{config.slaveCpu} 核</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">从库内存:</span>
                      <span className="font-medium text-gray-900 dark:text-white">{config.slaveMemory / 1024} GB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">从库存储:</span>
                      <span className="font-medium text-gray-900 dark:text-white">{formatStorage(config.slaveStorage)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">只读模式:</span>
                      <span className="font-medium text-gray-900 dark:text-white">{config.slaveReadOnly ? '是' : '否'}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <i className="fa-solid fa-exclamation-triangle mr-2"></i>
                    升级过程中主库会短暂锁定以导出数据，请在业务低峰期执行。
                  </p>
                </div>
              </div>
            )}

            {/* 进度展示步骤 */}
            {step === 'progress' && upgradeTask && (
              <div className="space-y-4">
                {/* 总进度条 */}
                <div className="mb-6">
                  <div className="flex justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      升级进度
                    </span>
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {upgradeTask.progress}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full transition-all duration-500 ${
                        upgradeTask.status === 'failed' || upgradeTask.status === 'rolled_back'
                          ? 'bg-red-500'
                          : upgradeTask.status === 'completed'
                          ? 'bg-green-500'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${upgradeTask.progress}%` }}
                    ></div>
                  </div>
                </div>

                {/* 步骤列表 */}
                <div className="space-y-2">
                  {stepNames.map((name, index) => {
                    const taskStep = upgradeTask.steps?.find(s => s.stepNum === index + 1);
                    const status = taskStep?.status || 'pending';
                    return (
                      <div
                        key={index}
                        className={`flex items-center p-3 rounded-lg ${
                          status === 'completed' ? 'bg-green-50 dark:bg-green-900/20' :
                          status === 'running' ? 'bg-blue-50 dark:bg-blue-900/20' :
                          status === 'failed' ? 'bg-red-50 dark:bg-red-900/20' :
                          'bg-gray-50 dark:bg-gray-700/50'
                        }`}
                      >
                        <i className={`fa-solid ${getStepStatusIcon(status)} mr-3`}></i>
                        <span className={`flex-1 ${
                          status === 'running' ? 'font-medium text-blue-700 dark:text-blue-300' :
                          status === 'completed' ? 'text-green-700 dark:text-green-300' :
                          status === 'failed' ? 'text-red-700 dark:text-red-300' :
                          'text-gray-500 dark:text-gray-400'
                        }`}>
                          {name}
                        </span>
                        {status === 'running' && (
                          <span className="text-xs text-blue-500">执行中...</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 错误信息 */}
                {(upgradeTask.status === 'failed' || upgradeTask.status === 'rolled_back') && upgradeTask.errorMessage && (
                  <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
                    <p className="text-sm text-red-800 dark:text-red-200">
                      <i className="fa-solid fa-exclamation-circle mr-2"></i>
                      {upgradeTask.errorMessage}
                    </p>
                  </div>
                )}

                {/* 成功信息 */}
                {upgradeTask.status === 'completed' && (
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <p className="text-sm text-green-800 dark:text-green-200">
                      <i className="fa-solid fa-check-circle mr-2"></i>
                      升级成功！页面即将刷新...
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 操作按钮 */}
          <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
            {step !== 'progress' && (
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600"
              >
                取消
              </button>
            )}

            {step === 'check' && checkResult?.canUpgrade && (
              <button
                onClick={() => setStep('config')}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                下一步
              </button>
            )}

            {step === 'config' && (
              <>
                <button
                  onClick={() => setStep('check')}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600"
                >
                  上一步
                </button>
                <button
                  onClick={() => setStep('confirm')}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  下一步
                </button>
              </>
            )}

            {step === 'confirm' && (
              <>
                <button
                  onClick={() => setStep('config')}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600"
                >
                  上一步
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? '提交中...' : '开始升级'}
                </button>
              </>
            )}

            {step === 'progress' && (upgradeTask?.status === 'failed' || upgradeTask?.status === 'rolled_back') && (
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600"
              >
                关闭
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

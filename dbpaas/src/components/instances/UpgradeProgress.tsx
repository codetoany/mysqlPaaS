import { useState, useEffect } from 'react';
import {
  getUpgradeTask,
  UpgradeTask,
  UpgradeStep,
  getUpgradeStatusText,
  getUpgradeStatusColor,
  getStepStatusText,
} from '@/api/upgradeService';

interface UpgradeProgressProps {
  taskId: string;
  onComplete?: () => void;
  onClose?: () => void;
}

export default function UpgradeProgress({ taskId, onComplete, onClose }: UpgradeProgressProps) {
  const [task, setTask] = useState<UpgradeTask | null>(null);
  const [loading, setLoading] = useState(true);

  // 轮询任务状态
  useEffect(() => {
    let interval: NodeJS.Timeout;

    const fetchTask = async () => {
      try {
        const data = await getUpgradeTask(taskId);
        setTask(data);
        setLoading(false);

        // 如果任务完成或失败，停止轮询
        if (data.status === 'completed' || data.status === 'failed' || data.status === 'rolled_back') {
          clearInterval(interval);
          if (data.status === 'completed') {
            onComplete?.();
          }
        }
      } catch (error) {
        console.error('Failed to fetch task:', error);
        setLoading(false);
      }
    };

    fetchTask();
    interval = setInterval(fetchTask, 2000); // 每2秒轮询一次

    return () => clearInterval(interval);
  }, [taskId, onComplete]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="text-center py-8 text-gray-500 dark:text-gray-400">
        任务不存在
      </div>
    );
  }

  const getStepIcon = (step: UpgradeStep) => {
    switch (step.status) {
      case 'completed':
        return <i className="fa-solid fa-check-circle text-green-500"></i>;
      case 'running':
        return <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-blue-500"></div>;
      case 'failed':
        return <i className="fa-solid fa-times-circle text-red-500"></i>;
      case 'skipped':
        return <i className="fa-solid fa-minus-circle text-gray-400"></i>;
      default:
        return <i className="fa-regular fa-circle text-gray-300"></i>;
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
      {/* 标题和状态 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">升级进度</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {task.master?.name} → 主从架构
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${getUpgradeStatusColor(task.status)} bg-opacity-10`}>
            {getUpgradeStatusText(task.status)}
          </span>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-500"
            >
              <i className="fa-solid fa-times"></i>
            </button>
          )}
        </div>
      </div>

      {/* 进度条 */}
      <div className="mb-6">
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-500 dark:text-gray-400">
            步骤 {task.currentStep} / {task.totalSteps}
          </span>
          <span className="font-medium text-gray-900 dark:text-white">{task.progress}%</span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
          <div
            className={`h-3 rounded-full transition-all duration-500 ${
              task.status === 'failed' ? 'bg-red-500' :
              task.status === 'completed' ? 'bg-green-500' : 'bg-blue-500'
            }`}
            style={{ width: `${task.progress}%` }}
          ></div>
        </div>
      </div>

      {/* 步骤列表 */}
      <div className="space-y-3">
        {task.steps?.map((step, index) => (
          <div
            key={step.id}
            className={`flex items-start p-3 rounded-lg ${
              step.status === 'running' ? 'bg-blue-50 dark:bg-blue-900/20' :
              step.status === 'completed' ? 'bg-green-50 dark:bg-green-900/20' :
              step.status === 'failed' ? 'bg-red-50 dark:bg-red-900/20' :
              'bg-gray-50 dark:bg-gray-700/50'
            }`}
          >
            <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center mr-3">
              {getStepIcon(step)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className={`font-medium ${
                  step.status === 'running' ? 'text-blue-800 dark:text-blue-200' :
                  step.status === 'completed' ? 'text-green-800 dark:text-green-200' :
                  step.status === 'failed' ? 'text-red-800 dark:text-red-200' :
                  'text-gray-600 dark:text-gray-400'
                }`}>
                  {step.stepNum}. {step.name}
                </p>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {getStepStatusText(step.status)}
                </span>
              </div>
              {step.message && (
                <p className={`text-sm mt-1 ${
                  step.status === 'failed' ? 'text-red-600 dark:text-red-300' : 'text-gray-500 dark:text-gray-400'
                }`}>
                  {step.message}
                </p>
              )}
              {step.startedAt && (
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  开始: {new Date(step.startedAt).toLocaleString()}
                  {step.endedAt && ` | 结束: ${new Date(step.endedAt).toLocaleString()}`}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 错误信息 */}
      {task.errorMessage && (
        <div className="mt-4 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
          <p className="text-sm text-red-800 dark:text-red-200">
            <i className="fa-solid fa-exclamation-circle mr-2"></i>
            {task.errorMessage}
          </p>
        </div>
      )}

      {/* 完成信息 */}
      {task.status === 'completed' && (
        <div className="mt-4 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
          <p className="text-sm text-green-800 dark:text-green-200">
            <i className="fa-solid fa-check-circle mr-2"></i>
            升级完成！从库已创建并开始同步数据。
          </p>
        </div>
      )}
    </div>
  );
}

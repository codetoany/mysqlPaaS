import { useState, useEffect } from 'react';
import { getInstanceDetail, getInstanceRealtimeMetrics, getInstanceMetrics, instanceAction, Instance } from '@/api/instanceService';
import { toast } from 'sonner';



// 自定义Hook：获取实例详情数据
export function useInstanceData(instanceId: string | undefined) {
  const [instance, setInstance] = useState<Instance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [historicalMetrics, setHistoricalMetrics] = useState<any[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(false);

  // 获取实例详情
  useEffect(() => {
    if (!instanceId) return;

    const fetchInstanceData = async () => {
      try {
        setLoading(true);
        const data = await getInstanceDetail(instanceId) as any;
        setInstance(data);
        setError(null);
      } catch (err) {
        console.error('获取实例详情失败:', err);
        // API调用失败
        setInstance(null);
        setError('获取实例详情失败');
      } finally {
        setLoading(false);
      }
    };

    const fetchHistoricalMetrics = async () => {
      try {
        const data = await getInstanceMetrics(instanceId!) as any;
        setHistoricalMetrics(data.metrics || []);
      } catch (err) {
        console.error('获取历史监控指标失败:', err);
      }
    };

    fetchInstanceData();
    fetchHistoricalMetrics();
  }, [instanceId]);

  // 获取实时性能指标
  const fetchRealtimeMetrics = async () => {
    if (!instanceId) return;

    try {
      setMetricsLoading(true);
      const data = await getInstanceRealtimeMetrics(instanceId);
      setMetrics(data);
      return data;
    } catch (err) {
      console.error('获取性能指标失败:', err);
      // 性能指标获取失败不显示toast通知，避免用户体验不佳
      return null;
    } finally {
      setMetricsLoading(false);
    }
  };

  // 初始加载时获取一次指标数据
  useEffect(() => {
    if (instance && instanceId) {
      fetchRealtimeMetrics();

      // 设置轮询获取最新指标
      const intervalId = setInterval(fetchRealtimeMetrics, 30000);

      return () => clearInterval(intervalId);
    }
  }, [instance, instanceId]);

  return {
    instance,
    loading,
    error,
    metrics,
    historicalMetrics,
    metricsLoading,
    refreshMetrics: fetchRealtimeMetrics
  };
}

// 自定义Hook：处理实例操作
export function useInstanceActions() {
  const [actionLoading, setActionLoading] = useState(false);

  const performAction = async (instanceId: string, action: string) => {
    try {
      setActionLoading(true);
      // 调用实例操作API
      await instanceAction(instanceId, action);
      toast.success(`实例${action}操作已提交`);
      return true;
    } catch (err) {
      console.error(`实例${action}失败:`, err);
      toast.error(`实例${action}失败`);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  return {
    actionLoading,
    startInstance: (id: string) => performAction(id, 'start'),
    stopInstance: (id: string) => performAction(id, 'stop'),
    restartInstance: (id: string) => performAction(id, 'restart')
  };
}
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  getAlertEvents,
  acknowledgeAlert,
  closeAlert,
  batchAlertAction,
  exportAlerts,
  AlertEvent,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  ALERT_METRICS,
} from '@/api/alertService';

export default function AlertEvents() {
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailEvent, setDetailEvent] = useState<AlertEvent | null>(null);

  const [filters, setFilters] = useState({
    status: '',
    severity: '',
    startTime: '',
    endTime: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await getAlertEvents({
        page,
        size: 20,
        ...filters,
      });
      setEvents(res.items || []);
      setTotal(res.total || 0);
    } catch (error) {
      console.error('加载告警事件失败:', error);
      toast.error('加载告警事件失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, filters]);

  // 每30秒自动刷新
  useEffect(() => {
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [page, filters]);

  const handleAcknowledge = async (id: string) => {
    try {
      await acknowledgeAlert(id);
      toast.success('告警已确认');
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    }
  };

  const handleClose = async (id: string) => {
    try {
      await closeAlert(id);
      toast.success('告警已关闭');
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    }
  };

  const handleBatchAction = async (action: 'acknowledge' | 'close') => {
    if (selectedIds.length === 0) {
      toast.error('请选择要操作的告警');
      return;
    }
    try {
      await batchAlertAction({ eventIds: selectedIds, action });
      toast.success(`已${action === 'acknowledge' ? '确认' : '关闭'} ${selectedIds.length} 条告警`);
      setSelectedIds([]);
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    }
  };

  const handleExport = () => {
    exportAlerts(filters);
    toast.success('正在导出告警数据...');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === events.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(events.map(e => e.id));
    }
  };

  const getSeverityBadge = (severity: string) => {
    const colors: Record<string, string> = {
      critical: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
      warning: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300',
      info: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
    };
    const label = ALERT_SEVERITIES.find(s => s.value === severity)?.label || severity;
    return <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${colors[severity] || colors.info}`}>{label}</span>;
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      firing: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
      acknowledged: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300',
      resolved: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
      closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
    };
    const label = ALERT_STATUSES.find(s => s.value === status)?.label || status;
    return <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${colors[status] || colors.closed}`}>{label}</span>;
  };

  const getMetricLabel = (metric: string) => {
    return ALERT_METRICS.find(m => m.value === metric)?.label || metric;
  };

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">告警事件</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">查看和处理告警事件</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={() => handleBatchAction('acknowledge')}
            disabled={selectedIds.length === 0}
            className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 disabled:opacity-50"
          >
            <i className="fa-solid fa-check mr-2"></i>
            批量确认
          </button>
          <button
            onClick={() => handleBatchAction('close')}
            disabled={selectedIds.length === 0}
            className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 disabled:opacity-50"
          >
            <i className="fa-solid fa-times mr-2"></i>
            批量关闭
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
          >
            <i className="fa-solid fa-download mr-2"></i>
            导出
          </button>
        </div>
      </div>

      {/* 筛选器 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4">
        <div className="grid grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">状态</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="">全部</option>
              {ALERT_STATUSES.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">级别</label>
            <select
              value={filters.severity}
              onChange={(e) => setFilters({ ...filters, severity: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="">全部</option>
              {ALERT_SEVERITIES.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">开始时间</label>
            <input
              type="date"
              value={filters.startTime}
              onChange={(e) => setFilters({ ...filters, startTime: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">结束时间</label>
            <input
              type="date"
              value={filters.endTime}
              onChange={(e) => setFilters({ ...filters, endTime: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
        </div>
      </div>


      {/* 事件列表 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-700/50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === events.length && events.length > 0}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                  />
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">规则/实例</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">指标</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">当前值/阈值</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">级别</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">状态</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">触发时间</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">加载中...</td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">暂无告警事件</td>
                </tr>
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(event.id)}
                        onChange={() => toggleSelect(event.id)}
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">{event.ruleName}</div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">{event.instanceName}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {getMetricLabel(event.metric)}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span className={event.value > event.threshold ? 'text-red-600' : 'text-gray-500'}>
                        {event.value.toFixed(2)}
                      </span>
                      <span className="text-gray-400"> / {event.threshold}</span>
                    </td>
                    <td className="px-6 py-4">{getSeverityBadge(event.severity)}</td>
                    <td className="px-6 py-4">{getStatusBadge(event.status)}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{event.firedAt}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end space-x-2">
                        <button
                          onClick={() => setDetailEvent(event)}
                          className="text-blue-600 hover:text-blue-800 p-1"
                          title="详情"
                        >
                          <i className="fa-solid fa-eye"></i>
                        </button>
                        {event.status === 'firing' && (
                          <button
                            onClick={() => handleAcknowledge(event.id)}
                            className="text-orange-600 hover:text-orange-800 p-1"
                            title="确认"
                          >
                            <i className="fa-solid fa-check"></i>
                          </button>
                        )}
                        {event.status !== 'closed' && (
                          <button
                            onClick={() => handleClose(event.id)}
                            className="text-gray-600 hover:text-gray-800 p-1"
                            title="关闭"
                          >
                            <i className="fa-solid fa-times"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 分页 */}
        {total > 20 && (
          <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
            <div className="text-sm text-gray-500">
              共 {total} 条记录
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded text-sm disabled:opacity-50"
              >
                上一页
              </button>
              <span className="px-3 py-1 text-sm text-gray-500">第 {page} 页</span>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={page * 20 >= total}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded text-sm disabled:opacity-50"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 详情弹窗 */}
      {detailEvent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-lg">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">告警详情</h3>
              <button onClick={() => setDetailEvent(null)} className="text-gray-400 hover:text-gray-500">
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">规则名称</label>
                  <p className="text-gray-900 dark:text-white">{detailEvent.ruleName}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">实例名称</label>
                  <p className="text-gray-900 dark:text-white">{detailEvent.instanceName}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">监控指标</label>
                  <p className="text-gray-900 dark:text-white">{getMetricLabel(detailEvent.metric)}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">当前值 / 阈值</label>
                  <p className="text-gray-900 dark:text-white">{detailEvent.value.toFixed(2)} / {detailEvent.threshold}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">告警级别</label>
                  <p>{getSeverityBadge(detailEvent.severity)}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">状态</label>
                  <p>{getStatusBadge(detailEvent.status)}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-500 dark:text-gray-400">触发时间</label>
                  <p className="text-gray-900 dark:text-white">{detailEvent.firedAt}</p>
                </div>
                {detailEvent.resolvedAt && (
                  <div>
                    <label className="text-sm text-gray-500 dark:text-gray-400">恢复时间</label>
                    <p className="text-gray-900 dark:text-white">{detailEvent.resolvedAt}</p>
                  </div>
                )}
                {detailEvent.ackedBy && (
                  <div>
                    <label className="text-sm text-gray-500 dark:text-gray-400">确认人</label>
                    <p className="text-gray-900 dark:text-white">{detailEvent.ackedBy} ({detailEvent.ackedAt})</p>
                  </div>
                )}
                {detailEvent.closedBy && (
                  <div>
                    <label className="text-sm text-gray-500 dark:text-gray-400">关闭人</label>
                    <p className="text-gray-900 dark:text-white">{detailEvent.closedBy} ({detailEvent.closedAt})</p>
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end rounded-b-xl">
              <button
                onClick={() => setDetailEvent(null)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

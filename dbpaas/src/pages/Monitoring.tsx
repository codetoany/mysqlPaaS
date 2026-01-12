import { useState, useEffect } from 'react';
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  Cell
} from 'recharts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { getInstanceMetrics, MetricDataPoint, getInstanceRealtimeMetrics, getGlobalMetrics } from '@/api/monitoringService';
import { getInstances, Instance } from '@/api/instanceService';

const mockPerformanceTrendData = [
  { time: '00:00', cpu: 30, memory: 45, connections: 80 },
  { time: '04:00', cpu: 25, memory: 42, connections: 65 },
  { time: '08:00', cpu: 45, memory: 55, connections: 120 },
  { time: '12:00', cpu: 65, memory: 70, connections: 180 },
  { time: '16:00', cpu: 75, memory: 78, connections: 210 },
  { time: '20:00', cpu: 55, memory: 65, connections: 150 },
];

const mockInstancePerformanceData = [
  { name: 'erp-dev', tps: 1200, qps: 8500, latency: 18 },
  { name: 'erp-test', tps: 850, qps: 5200, latency: 12 },
  { name: 'user-service', tps: 620, qps: 3800, latency: 15 },
  { name: 'order-service', tps: 950, qps: 6800, latency: 22 },
  { name: 'product-service', tps: 480, qps: 2900, latency: 10 },
];

const mockResourceUsageData = [
  { name: 'CPU', usage: 0, fill: '#3b82f6' },
  { name: '内存', usage: 0, fill: '#10b981' },
  { name: '存储', usage: 0, fill: '#f59e0b' },
  { name: '连接数', usage: 0, fill: '#ef4444' },
];

// 图表颜色
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

// 空状态提示组件
const EmptyState = ({ message, icon }: { message: string; icon: string }) => (
  <div className="flex flex-col items-center justify-center h-full text-gray-400">
    <i className={`${icon} text-4xl mb-3`}></i>
    <p className="text-sm">{message}</p>
  </div>
);

export default function Monitoring() {
  const [timeRange, setTimeRange] = useState('day');
  const [selectedInstance, setSelectedInstance] = useState('all'); // 默认选中全部实例汇总
  const [commandFilter, setCommandFilter] = useState('all');
  const [timeGranularity, setTimeGranularity] = useState('hour');
  const [realtimeMetrics, setRealtimeMetrics] = useState<any>(null);
  const [instancePerformanceData, setInstancePerformanceData] = useState<any[]>([]);
  const [resourceUsageData, setResourceUsageData] = useState<any[]>(mockResourceUsageData);
  const [performanceTrendData, setPerformanceTrendData] = useState<any[]>([]);

  const [instances, setInstances] = useState<Instance[]>([]);
  const [metrics, setMetrics] = useState<MetricDataPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasData, setHasData] = useState(false);

  // 获取实例列表
  useEffect(() => {
    const fetchInstances = async () => {
      try {
        const res = await getInstances() as any;
        const instanceList = res.items || [];
        setInstances(instanceList);
      } catch (error) {
        console.error('Failed to fetch instances:', error);
      }
    };
    fetchInstances();
  }, []);

  // 获取监控指标
  useEffect(() => {
    // 使用 AbortController 取消之前的请求
    const abortController = new AbortController();
    
    const fetchGlobalData = async () => {
      try {
        setIsLoading(true);
        const res = await getGlobalMetrics();
        
        // 检查是否已被取消
        if (abortController.signal.aborted) return;
        
        console.log('[Monitoring] Global metrics response:', res);
        const realtimeData = {
          cpuUsage: Math.round(res.cpuUsage || 0),
          memoryUsage: Math.round(res.memoryUsage || 0),
          connections: res.connections || 0,
          diskUsage: Math.round(res.diskUsage || 0)
        };
        console.log('[Monitoring] Setting realtime metrics:', realtimeData);
        setRealtimeMetrics(realtimeData);
        setMetrics(res.history || []);
        setPerformanceTrendData(res.history || []);
        setInstancePerformanceData(res.instancePerformance || []);
        setResourceUsageData((res.resourceUsage || []).map((item: any) => ({
          ...item,
          usage: Math.round(item.usage)
        })));
        setHasData(true);
      } catch (error: any) {
        if (error?.name === 'AbortError' || abortController.signal.aborted) return;
        console.error('Failed to fetch global metrics:', error);
        setHasData(false);
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    if (selectedInstance === 'all') {
      fetchGlobalData();
      return () => abortController.abort();
    }

    const fetchMetrics = async () => {
      try {
        setIsLoading(true);
        const [metricsRes, realtimeRes] = await Promise.all([
          getInstanceMetrics(selectedInstance, { granularity: timeGranularity }),
          getInstanceRealtimeMetrics(selectedInstance)
        ]);
        
        // 检查是否已被取消
        if (abortController.signal.aborted) return;
        
        console.log('[Monitoring] Instance metrics response:', metricsRes);
        console.log('[Monitoring] Instance realtime response:', realtimeRes);
        setMetrics(metricsRes.metrics || []);
        setPerformanceTrendData(metricsRes.metrics || []);
        setRealtimeMetrics(realtimeRes);
        setResourceUsageData([
          { name: 'CPU', usage: Math.round(realtimeRes.cpuUsage || 0), fill: '#3b82f6' },
          { name: '内存', usage: Math.round(realtimeRes.memoryUsage || 0), fill: '#10b981' },
          { name: '存储', usage: Math.round(realtimeRes.diskUsage || 0), fill: '#f59e0b' },
          { name: '连接数', usage: Math.min(100, Math.round((realtimeRes.connections || 0) / 100 * 100)), fill: '#ef4444' },
        ]);
        setInstancePerformanceData([]); // 单实例模式下可清空对比数据
        setHasData(true);
      } catch (error: any) {
        if (error?.name === 'AbortError' || abortController.signal.aborted) return;
        console.error('Failed to fetch metrics:', error);
        toast.error('获取监控数据失败');
        setHasData(false);
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };
    fetchMetrics();
    
    return () => abortController.abort();
  }, [selectedInstance, timeGranularity]);

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">监控中心</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">数据库性能与健康状态监控</p>
        </div>

        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          {/* 实例筛选 */}
          <div className="relative w-full md:w-48">
            <select
              value={selectedInstance}
              onChange={(e) => setSelectedInstance(e.target.value)}
              className="block w-full pl-3 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white appearance-none"
            >
              <option value="all">全部实例汇总</option>
              {instances.filter(inst => inst.status === 'running').map(inst => (
                <option key={inst.id} value={inst.id}>{inst.name}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
              <i className="fa-solid fa-chevron-down text-xs"></i>
            </div>
          </div>

          {/* 命令类型筛选 */}
          <div className="relative w-full md:w-48">
            <select
              value={commandFilter}
              onChange={(e) => setCommandFilter(e.target.value)}
              className="block w-full pl-3 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white appearance-none"
            >
              <option value="all">所有命令</option>
              <option value="select">SELECT</option>
              <option value="insert">INSERT</option>
              <option value="update">UPDATE</option>
              <option value="delete">DELETE</option>
              <option value="ddl">DDL</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
              <i className="fa-solid fa-chevron-down text-xs"></i>
            </div>
          </div>

          {/* 时间范围筛选 */}
          <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
            <button
              onClick={() => setTimeRange('day')}
              className={`px-3 py-1 text-sm rounded-md ${timeRange === 'day'
                ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-300'
                }`}
            >
              今日
            </button>
            <button
              onClick={() => setTimeRange('week')}
              className={`px-3 py-1 text-sm rounded-md ${timeRange === 'week'
                ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-300'
                }`}
            >
              本周
            </button>
            <button
              onClick={() => setTimeRange('month')}
              className={`px-3 py-1 text-sm rounded-md ${timeRange === 'month'
                ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-300'
                }`}
            >
              本月
            </button>
          </div>

          {/* 时间颗粒度筛选 */}
          <div className="relative w-full md:w-36">
            <select
              value={timeGranularity}
              onChange={(e) => setTimeGranularity(e.target.value)}
              className="block w-full pl-3 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white appearance-none"
            >
              <option value="minute">分钟</option>
              <option value="hour">小时</option>
              <option value="day">天</option>
              <option value="week">周</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
              <i className="fa-solid fa-chevron-down text-xs"></i>
            </div>
          </div>

          <button className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-all duration-200 w-full md:w-auto justify-center">
            <i className="fa-solid fa-download mr-2"></i>
            导出报告
          </button>
        </div>
      </div>

      {/* 加载状态 */}
      {isLoading && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500 dark:text-gray-400">正在获取监控数据...</p>
        </div>
      )}

      {/* 资源概览卡片 */}
      {!isLoading && (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* CPU使用率 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">CPU使用率</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {realtimeMetrics ? `${Math.round(realtimeMetrics.cpuUsage)}%` : '--'}
              </h3>
              <p className="text-xs text-red-500 flex items-center mt-2">
                <i className="fa-solid fa-arrow-up mr-1"></i>
                <span>动态获取</span>
              </p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
              <i className="fa-solid fa-microchip text-blue-600 dark:text-blue-400 text-xl"></i>
            </div>
          </div>
        </div>

        {/* 内存使用率 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">内存使用率</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {realtimeMetrics ? `${Math.round(realtimeMetrics.memoryUsage)}%` : '--'}
              </h3>
              <p className="text-xs text-yellow-500 flex items-center mt-2">
                <i className="fa-solid fa-arrow-up mr-1"></i>
                <span>动态获取</span>
              </p>
            </div>
            <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
              <i className="fa-solid fa-memory text-purple-600 dark:text-purple-400 text-xl"></i>
            </div>
          </div>
        </div>

        {/* 存储使用率 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">存储使用率</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {realtimeMetrics ? `${Math.round(realtimeMetrics.diskUsage)}%` : '--'}
              </h3>
              <p className="text-xs text-green-500 flex items-center mt-2">
                <i className="fa-solid fa-arrow-down mr-1"></i>
                <span>动态获取</span>
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <i className="fa-solid fa-hdd text-green-600 dark:text-green-400 text-xl"></i>
            </div>
          </div>
        </div>

        {/* 活跃连接数 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">活跃连接数</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {realtimeMetrics ? realtimeMetrics.connections : '--'}
              </h3>
              <p className="text-xs text-red-500 flex items-center mt-2">
                <i className="fa-solid fa-arrow-up mr-1"></i>
                <span>动态获取</span>
              </p>
            </div>
            <div className="p-3 bg-yellow-100 dark:bg-yellow-900/30 rounded-lg">
              <i className="fa-solid fa-plug text-yellow-600 dark:text-yellow-400 text-xl"></i>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 性能趋势图表 */}
      {!isLoading && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 系统性能趋势 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">系统性能趋势</h2>
          </div>
          <div className="p-6">
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.length > 0 ? metrics : performanceTrendData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="time" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'white',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="cpu"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name="CPU使用率(%)"
                  />
                  <Line
                    type="monotone"
                    dataKey="memory"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name="内存使用率(%)"
                  />
                  <Line
                    type="monotone"
                    dataKey="connections"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name="连接数"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* 资源使用率 - 使用柱状图正确展示各资源独立的使用率 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">资源使用率</h2>
          </div>
          <div className="p-6">
            <div className="h-80 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={realtimeMetrics ? [
                    { name: 'CPU', usage: Math.round(realtimeMetrics.cpuUsage || 0), fill: '#3b82f6' },
                    { name: '内存', usage: Math.round(realtimeMetrics.memoryUsage || 0), fill: '#10b981' },
                    { name: '存储', usage: Math.round(realtimeMetrics.diskUsage || 0), fill: '#f59e0b' },
                    { name: '连接数', usage: Math.min(100, Math.round((realtimeMetrics.connections || 0) / 100 * 100)), fill: '#ef4444' },
                  ] : resourceUsageData}
                  layout="vertical"
                  margin={{ top: 20, right: 30, left: 60, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e5e7eb" />
                  <XAxis 
                    type="number" 
                    domain={[0, 100]} 
                    axisLine={false} 
                    tickLine={false}
                    tickFormatter={(value) => `${value}%`}
                  />
                  <YAxis 
                    type="category" 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false}
                    width={50}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}%`, '使用率']}
                    contentStyle={{
                      backgroundColor: 'white',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                    }}
                  />
                  <Bar 
                    dataKey="usage" 
                    radius={[0, 4, 4, 0]}
                    label={{ position: 'right', formatter: (value: number) => `${value}%` }}
                  >
                    {(realtimeMetrics ? [
                      { name: 'CPU', usage: Math.round(realtimeMetrics.cpuUsage || 0), fill: '#3b82f6' },
                      { name: '内存', usage: Math.round(realtimeMetrics.memoryUsage || 0), fill: '#10b981' },
                      { name: '存储', usage: Math.round(realtimeMetrics.diskUsage || 0), fill: '#f59e0b' },
                      { name: '连接数', usage: Math.min(100, Math.round((realtimeMetrics.connections || 0) / 100 * 100)), fill: '#ef4444' },
                    ] : resourceUsageData).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill || COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 实例性能对比 */}
      {!isLoading && instancePerformanceData.length > 0 && (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">实例性能对比</h2>
        </div>
        <div className="p-6">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={instancePerformanceData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }}
                />
                <Legend />
                <Bar dataKey="tps" name="TPS" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="qps" name="QPS" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      )}

      {/* 延迟监控 */}
      {!isLoading && instancePerformanceData.length > 0 && (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">实例响应延迟 (ms)</h2>
        </div>
        <div className="p-6">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={instancePerformanceData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="latency"
                  stroke="#f59e0b"
                  fill="url(#colorLatency)"
                  strokeWidth={2}
                />
                <defs>
                  <linearGradient id="colorLatency" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
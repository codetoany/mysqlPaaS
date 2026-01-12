import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, Legend
} from 'recharts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  getDashboardOverview,
  getRecentAlerts,
  getRecentActivities,
  getResourceTrends,
  getSystemResources,
  DashboardOverview,
  AlertItem,
  ActivityItem,
  SystemResources
} from '@/api/dashboardService';
import { getGroupsResourcesDistribution, GroupResourceDistributionItem } from '@/api/groupService';
import { getAlertStats, AlertStats } from '@/api/alertService';

// 图表颜色
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

// 资源趋势数据类型
interface ResourceTrendDataPoint {
  time: string;
  cpu: number;
  memory: number;
  storage: number;
}

// 圆环图组件
const UsageRingChart = ({ value, label, total, unit, color }: { 
  value: number; 
  label: string; 
  total: string;
  unit: string;
  color: string;
}) => {
  const data = [
    { name: 'used', value: value },
    { name: 'free', value: Math.max(0, 100 - value) }
  ];
  const RING_COLORS = [color, '#e5e7eb'];
  
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-28 h-28">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={30}
              outerRadius={42}
              paddingAngle={0}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
            >
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={RING_COLORS[index]} strokeWidth={0} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(value)}%</span>
        </div>
      </div>
      <span className="mt-2 text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
      <span className="text-xs text-gray-500 dark:text-gray-400">{total} {unit}</span>
    </div>
  );
};

export default function SystemAdminDashboard() {
  const [timeRange, setTimeRange] = useState('week');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [groupDistribution, setGroupDistribution] = useState<GroupResourceDistributionItem[]>([]);
  const [alertStats, setAlertStats] = useState<AlertStats | null>(null);
  const [resourceTrendData, setResourceTrendData] = useState<ResourceTrendDataPoint[]>([]);
  const [systemResources, setSystemResources] = useState<SystemResources | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [trendPeriod, setTrendPeriod] = useState('month');

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const [overviewData, alertsData, activitiesData, distributionData, alertStatsData, sysResources] = await Promise.all([
        getDashboardOverview() as Promise<DashboardOverview>,
        getRecentAlerts({ limit: 5 }) as Promise<{ items: AlertItem[] }>, // 假设返回格式包含 items
        getRecentActivities({ limit: 5 }) as Promise<{ items: ActivityItem[] }>,
        getGroupsResourcesDistribution(),
        getAlertStats().catch(() => null), // 告警统计可能失败，不影响其他数据
        getSystemResources().catch(() => null)
      ]);

      setOverview(overviewData);
      // 后端接口可能直接返回数组或对象，这里根据拦截器返回的数据部分进行兼容处理
      setAlerts((alertsData as any).items || (Array.isArray(alertsData) ? alertsData : []));
      setActivities((activitiesData as any).items || (Array.isArray(activitiesData) ? activitiesData : []));
      setGroupDistribution(distributionData.storageDistribution || []);
      setAlertStats(alertStatsData);
      setSystemResources(sysResources);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
      toast.error('获取仪表盘数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  // 获取资源趋势数据
  const fetchResourceTrends = async (period: string) => {
    try {
      const data = await getResourceTrends({ period }) as any;
      if (data && data.dataPoints) {
        setResourceTrendData(data.dataPoints.map((point: any) => ({
          time: point.time,
          cpu: Math.max(0, Math.round(point.cpu * 10) / 10),
          memory: Math.max(0, Math.round(point.memory * 10) / 10),
          storage: Math.max(0, Math.round(point.storage * 10) / 10)
        })));
      }
    } catch (error) {
      console.error('Failed to fetch resource trends:', error);
      // 使用默认数据
      setResourceTrendData([
        { time: '1月', cpu: 40, memory: 65, storage: 55 },
        { time: '2月', cpu: 45, memory: 68, storage: 58 },
        { time: '3月', cpu: 52, memory: 72, storage: 62 },
        { time: '4月', cpu: 58, memory: 75, storage: 68 },
        { time: '5月', cpu: 65, memory: 78, storage: 72 },
        { time: '6月', cpu: 70, memory: 82, storage: 78 }
      ]);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    fetchResourceTrends(trendPeriod);

    // 每30秒自动刷新数据
    const interval = setInterval(() => {
      fetchDashboardData();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchResourceTrends(trendPeriod);
  }, [trendPeriod]);

  // 转换图表数据
  const groupChartData = groupDistribution.slice(0, 5).map(item => ({
    name: item.groupName,
    value: parseFloat(item.storageUsed) || 0
  }));

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">平台概览</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">平台整体资源状况和活动概览</p>
        </div>
      </div>

      {/* 核心指标卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <MetricCard
          title="总实例数"
          value={overview?.totalInstances || 0}
          trend={`${overview?.instanceGrowthRate || 0}% 较上月`}
          icon={<i className="fa-solid fa-database text-blue-600"></i>}
          bgColor="bg-blue-100"
          loading={isLoading}
        />
        <MetricCard
          title="总用户数"
          value={overview?.totalUsers || 0}
          trend={`${overview?.userGrowthRate || 0}% 较上月`}
          icon={<i className="fa-solid fa-users text-purple-600"></i>}
          bgColor="bg-purple-100"
          loading={isLoading}
        />
        <MetricCard
          title="总组数"
          value={overview?.totalGroups || 0}
          trend={`${overview?.groupGrowthRate || 0}% 较上月`}
          icon={<i className="fa-solid fa-sitemap text-green-600"></i>}
          bgColor="bg-green-100"
          loading={isLoading}
        />
        <MetricCard
          title="总存储消耗"
          value={overview?.totalStorage || '0 GB'}
          trend={`${overview?.storageGrowthRate || 0}% 较上月`}
          icon={<i className="fa-solid fa-server text-yellow-600"></i>}
          bgColor="bg-yellow-100"
          loading={isLoading}
        />
        <MetricCard
          title="活跃告警"
          value={alertStats?.totalActive || 0}
          trend={`今日 ${alertStats?.todayCount || 0} 条`}
          icon={<i className="fa-solid fa-bell text-red-600"></i>}
          bgColor="bg-red-100"
          loading={isLoading}
          trendColor={alertStats?.totalActive ? "text-red-500" : "text-green-500"}
          link="/alerts/events"
        />
      </div>

      {/* 图表区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 系统资源负载 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 font-semibold text-gray-900 dark:text-white">
            系统资源负载
          </div>
          <div className="p-6">
            {isLoading ? (
              <div className="h-40 flex items-center justify-center text-gray-500">加载中...</div>
            ) : systemResources ? (
              <div className="flex justify-around items-center">
                <UsageRingChart 
                  value={systemResources.cpuUsage || 0} 
                  label="CPU使用率" 
                  total={`${systemResources.totalCPU || 0}`}
                  unit="核"
                  color="#3b82f6" 
                />
                <UsageRingChart 
                  value={systemResources.memoryUsage || 0} 
                  label="内存使用率" 
                  total={`${systemResources.totalMemory || 0}`}
                  unit="GB"
                  color="#10b981" 
                />
                <UsageRingChart 
                  value={systemResources.storageUsage || 0} 
                  label="存储使用率" 
                  total={`${systemResources.totalStorageGB || 0}`}
                  unit="GB"
                  color="#f59e0b" 
                />
              </div>
            ) : (
              <div className="h-40 flex items-center justify-center text-gray-500">暂无数据</div>
            )}
            {systemResources && (
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 text-center text-sm text-gray-500 dark:text-gray-400">
                运行中实例: {systemResources.instanceCount || 0} 个
              </div>
            )}
          </div>
        </div>

        {/* 平台资源趋势 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
            <span className="font-semibold text-gray-900 dark:text-white">平台资源趋势</span>
            <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
              <button
                onClick={() => setTrendPeriod('day')}
                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                  trendPeriod === 'day'
                    ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                今日
              </button>
              <button
                onClick={() => setTrendPeriod('week')}
                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                  trendPeriod === 'week'
                    ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                本周
              </button>
              <button
                onClick={() => setTrendPeriod('month')}
                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                  trendPeriod === 'month'
                    ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                近6月
              </button>
            </div>
          </div>
          <div className="p-6">
            <div className="h-64">
              {isLoading ? (
                <div className="h-full flex items-center justify-center text-gray-500">加载中...</div>
              ) : resourceTrendData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-500">暂无数据</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={resourceTrendData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
                    <Tooltip 
                      formatter={(value: number) => [`${value.toFixed(1)}%`, '']}
                      contentStyle={{
                        backgroundColor: 'white',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="cpu" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }} name="CPU(%)" />
                    <Line type="monotone" dataKey="memory" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} name="内存(%)" />
                    <Line type="monotone" dataKey="storage" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4 }} name="存储(%)" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 平台健康与审计 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 全局告警列表 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">全局告警列表</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">实例</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">消息</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">时间</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {isLoading ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">加载中...</td></tr>
                ) : alerts.length === 0 ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">无异常告警</td></tr>
                ) : alerts.map((alert) => (
                  <tr key={alert.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{alert.instance}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${alert.severity === 'critical' || alert.severity === 'error' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                        {alert.severity === 'critical' ? '严重' : '同步'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{alert.title}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{alert.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 活动日志 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">平台活动日志</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">用户</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">资源</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">时间</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {isLoading ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">加载中...</td></tr>
                ) : activities.length === 0 ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">无近期活动</td></tr>
                ) : activities.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{log.user}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{log.action}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{log.resource}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{log.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, trend, icon, bgColor, loading, trendColor, link }: any) {
  const navigate = useNavigate();
  
  const content = (
    <div className={cn(
      "bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow",
      link && "cursor-pointer"
    )}
    onClick={() => link && navigate(link)}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
          {loading ? (
            <div className="h-8 w-16 bg-gray-200 dark:bg-gray-700 animate-pulse mt-1 rounded"></div>
          ) : (
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{value}</h3>
          )}
          <p className={cn("text-xs flex items-center mt-2", trendColor || "text-green-500")}>
            <i className="fa-solid fa-arrow-up mr-1"></i>
            <span>{trend}</span>
          </p>
        </div>
        <div className={cn("p-3 rounded-lg", bgColor)}>
          {icon}
        </div>
      </div>
    </div>
  );
  
  return content;
}
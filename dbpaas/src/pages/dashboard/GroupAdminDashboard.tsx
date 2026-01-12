import { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/authContext';
import { getDashboardOverview, getRecentAlerts, DashboardOverview, AlertItem } from '@/api/dashboardService';
import { getInstances, Instance } from '@/api/instanceService';
import { getUsers, User } from '@/api/userService';
import { getGroupResources, GroupResourceResponse } from '@/api/groupService';
import { getAlertStats, AlertStats } from '@/api/alertService';

// 图表颜色
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

export default function GroupAdminDashboard() {
  const { user } = useContext(AuthContext);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [members, setUsers] = useState<User[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [groupResources, setGroupResources] = useState<GroupResourceResponse | null>(null);
  const [alertStats, setAlertStats] = useState<AlertStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('instances');

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [overviewData, instancesData, usersData, alertsData, alertStatsData] = await Promise.all([
        getDashboardOverview() as any as Promise<DashboardOverview>,
        getInstances({ size: 10 }) as Promise<any>,
        getUsers({ size: 10 }) as Promise<any>,
        getRecentAlerts({ limit: 5 }) as Promise<any>,
        getAlertStats().catch(() => null)
      ]);

      setOverview(overviewData);
      setInstances(instancesData.items || []);
      setUsers(usersData.items || []);
      setAlerts(alertsData.items || (Array.isArray(alertsData) ? alertsData : []));
      setAlertStats(alertStatsData);

      if (user?.groupId) {
        const groupRes = await getGroupResources(user.groupId);
        setGroupResources(groupRes);
      }
    } catch (error) {
      console.error('Failed to fetch group admin dashboard data:', error);
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user?.groupId]);

  // 处理创建新实例
  const handleCreateInstance = () => {
    toast.info('创建新实例功能即将上线');
  };

  // 处理邀请新成员
  const handleInviteMember = () => {
    toast.info('邀请新成员功能即将上线');
  };

  // 转换图表数据 - 实例资源
  const instanceChartData = instances.slice(0, 5).map(inst => ({
    name: inst.name,
    value: parseInt(inst.storage) || 0
  }));

  // 转换图表数据 - 成员分布
  const memberChartData = members.slice(0, 5).map(m => ({
    name: m.name,
    instances: 1 // 模拟数据或根据实例列表统计
  }));

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">团队管理面板</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">{user?.groupName || '我的团队'} - 资源与成员概览</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={handleCreateInstance}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-all duration-200"
          >
            <i className="fa-solid fa-plus mr-2"></i>
            创建新实例
          </button>
          <button
            onClick={handleInviteMember}
            className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 transition-all duration-200"
          >
            <i className="fa-solid fa-user-plus mr-2"></i>
            邀请成员
          </button>
        </div>
      </div>

      {/* 核心指标卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <MetricCard
          title="本组实例总数"
          value={overview?.totalInstances || 0}
          icon={<i className="fa-solid fa-database text-blue-600"></i>}
          bgColor="bg-blue-100"
          loading={isLoading}
        />
        <MetricCard
          title="本组成员数"
          value={overview?.totalUsers || 0}
          icon={<i className="fa-solid fa-users text-purple-600"></i>}
          bgColor="bg-purple-100"
          loading={isLoading}
        />
        <MetricCard
          title="待处理告警"
          value={alertStats?.totalActive || alerts.length || overview?.pendingAlerts || 0}
          icon={<i className="fa-solid fa-bell text-red-600"></i>}
          bgColor="bg-red-100"
          loading={isLoading}
          trendColor="text-red-500"
          link="/alerts/events"
        />
      </div>

      {/* 资源配额使用情况 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-base font-medium text-gray-900 dark:text-white">实例配额</h3>
            <span className="text-sm text-gray-500">{overview?.totalInstances || 0} / 50 个</span>
          </div>
          <ProgressBar percentage={((overview?.totalInstances || 0) / 50) * 100} color="bg-blue-600" />
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-base font-medium text-gray-900 dark:text-white">存储配额</h3>
            <span className="text-sm text-gray-500">{overview?.totalStorage || '0 GB'} / 500GB</span>
          </div>
          <ProgressBar percentage={groupResources?.storageUsageRate || 0} color="bg-yellow-500" />
        </div>
      </div>

      {/* 图表区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 font-semibold text-gray-900 dark:text-white">
            组内资源消耗Top 5实例
          </div>
          <div className="p-6 h-64">
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-gray-500">加载中...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={instanceChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {instanceChartData.map((_entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-700 font-semibold text-gray-900 dark:text-white">
            组内成员资源分配
          </div>
          <div className="p-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={memberChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="instances"
                  label={({ name }) => name}
                  labelLine={false}
                >
                  {memberChartData.map((_entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 列表模块 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="border-b border-gray-100 dark:border-gray-700 flex">
          <TabButton active={activeTab === 'instances'} onClick={() => setActiveTab('instances')} label="组内实例列表" />
          <TabButton active={activeTab === 'members'} onClick={() => setActiveTab('members')} label="组内成员列表" />
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'instances' ? (
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">实例名称</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">存储</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {instances.map((inst) => (
                  <tr key={inst.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{inst.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <span className={`px-2 py-1 rounded-full text-xs ${inst.status === 'running' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                        {inst.status === 'running' ? '运行中' : '停止'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{inst.storage}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{inst.created}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">用户名</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">姓名</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">角色</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {members.map((member) => (
                  <tr key={member.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{member.username}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{member.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{member.role}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{member.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon, bgColor, loading, trendColor, link }: any) {
  const navigate = useNavigate();
  
  return (
    <div 
      className={cn(
        "bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700",
        link && "cursor-pointer hover:shadow-md transition-shadow"
      )}
      onClick={() => link && navigate(link)}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          {loading ? (
            <div className="h-8 w-16 bg-gray-200 dark:bg-gray-700 animate-pulse mt-1 rounded"></div>
          ) : (
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{value}</h3>
          )}
        </div>
        <div className={cn("p-3 rounded-lg", bgColor)}>{icon}</div>
      </div>
    </div>
  );
}

function ProgressBar({ percentage, color }: { percentage: number; color: string }) {
  return (
    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
      <div
        className={cn(color, "h-2.5 rounded-full transition-all duration-500")}
        style={{ width: `${Math.min(percentage, 100)}%` }}
      ></div>
    </div>
  );
}

function TabButton({ active, onClick, label }: any) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-6 py-4 text-sm font-medium transition-colors",
        active
          ? "text-blue-600 border-b-2 border-blue-600"
          : "text-gray-500 hover:text-gray-700"
      )}
    >
      {label}
    </button>
  );
}
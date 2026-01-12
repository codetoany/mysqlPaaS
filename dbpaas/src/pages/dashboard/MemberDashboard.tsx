import { useState, useEffect, useContext } from 'react';
import { AuthContext } from '@/contexts/authContext';
import { toast } from 'sonner';
import { getInstances, Instance, instanceAction } from '@/api/instanceService';
import { getUserDashboardData, UserDashboardData } from '@/api/dashboardService';

export default function MemberDashboard() {
  const { user } = useContext(AuthContext);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [dashboardData, setDashboardData] = useState<UserDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [instancesRes, userData] = await Promise.all([
        getInstances({ size: 10 }) as Promise<any>,
        getUserDashboardData() as any as Promise<UserDashboardData>
      ]);
      setInstances(instancesRes.items || []);
      setDashboardData(userData);
    } catch (error) {
      console.error('Failed to fetch member dashboard data:', error);
      toast.error('加载工作台数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // 计算总存储
  const totalStorage = instances.reduce((sum, instance) => {
    const storageNum = parseInt(instance.storage) || 0;
    return sum + storageNum;
  }, 0);

  // 处理创建新实例
  const handleCreateInstance = () => {
    toast.info('创建新实例功能即将上线');
  };

  // 处理实例操作
  const handleAction = async (instanceId: string, action: string) => {
    try {
      await instanceAction(instanceId, action);
      toast.success(`操作 ${action} 已下发`);
      fetchData();
    } catch (error) {
      toast.error(`操作 ${action} 失败`);
    }
  };

  // 处理复制连接信息
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label}已复制到剪贴板`);
    }).catch(err => {
      toast.error('复制失败，请手动复制');
      console.error(err);
    });
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">我的工作台</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">欢迎回来，{user.name} - {user.groupName || '默认组'}</p>
        </div>
        <button
          onClick={handleCreateInstance}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-all duration-200"
        >
          <i className="fa-solid fa-plus mr-2"></i>
          创建新实例
        </button>
      </div>

      {/* 个人资源统计 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">我的实例总数</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{isLoading ? '...' : instances.length}</h3>
              <p className="text-xs text-gray-500 mt-2">运行中: {instances.filter(i => i.status === 'running').length}</p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
              <i className="fa-solid fa-database text-blue-600 text-xl"></i>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">已使用存储空间</p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{totalStorage} GB</h3>
              <p className="text-xs text-gray-500 mt-2">待处理告警: {dashboardData?.myAlerts || 0}</p>
            </div>
            <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
              <i className="fa-solid fa-hdd text-purple-600 text-xl"></i>
            </div>
          </div>
        </div>
      </div>

      {/* 我的实例列表 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-gray-700 font-semibold text-gray-900 dark:text-white">
          我的实例列表
        </div>

        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-12 text-center text-gray-500">加载中...</div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">实例名称</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">模式</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">版本</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">操作</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {instances.map((instance) => (
                  <tr key={instance.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{instance.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{instance.type || '单机'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{instance.version}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${instance.status === 'running' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                        {instance.status === 'running' ? '运行中' : '停止'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      <div className="flex justify-end space-x-2">
                        {instance.connection && (
                          <button
                            onClick={() => {
                              const conn = instance.connection!;
                              const cmd = `mysql -h ${conn.host} -P ${conn.port} -u ${conn.username} -D ${conn.database}`;
                              copyToClipboard(cmd, '连接命令');
                            }}
                            className="text-gray-600 hover:text-gray-900 p-1"
                            title="复制连接串"
                          >
                            <i className="fa-solid fa-copy"></i>
                          </button>
                        )}
                        <button
                          onClick={() => handleAction(instance.id, instance.status === 'running' ? 'stop' : 'start')}
                          className={instance.status === 'running' ? "text-orange-600 hover:text-orange-900 p-1" : "text-green-600 hover:text-green-900 p-1"}
                          title={instance.status === 'running' ? '停止' : '启动'}
                        >
                          <i className={instance.status === 'running' ? 'fa-solid fa-power-off' : 'fa-solid fa-play'}></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!isLoading && instances.length === 0 && (
            <div className="py-12 text-center text-gray-500 italic">暂无实例</div>
          )}
        </div>
      </div>
    </div>
  );
}
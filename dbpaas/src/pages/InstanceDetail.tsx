import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { useInstanceData, useInstanceActions } from '@/hooks/useInstanceData';
import { getInstanceConfigurations, updateInstanceConfigurations, InstanceConfigurationItem } from '@/api/instanceService';
import { getBackups, Backup, restoreBackup, deleteBackup, downloadBackup } from '@/api/backupService';
import { getInstanceWhitelist, addIPToWhitelist, deleteWhitelistItem, batchAddToWhitelist, WhitelistItem } from '@/api/whitelistService';
import { getSlowQueries, getSlowQueryDetail, SlowQueryItem, SlowQueryDetail } from '@/api/slowQueryService';
import CreateBackupModal from '@/components/backup/CreateBackupModal';
import BackupPolicyModal from '@/components/backup/BackupPolicyModal';
import { UpgradeDialog, ReplicationStatus, ScaleDialog } from '@/components/instances';
import { toast } from 'sonner';

// 圆环图组件
const UsageRingChart = ({ value, label, color }: { value: number; label: string; color: string }) => {
  const data = [
    { name: 'used', value: value },
    { name: 'free', value: 100 - value }
  ];
  const COLORS = [color, '#e5e7eb'];
  
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-32 h-32">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={35}
              outerRadius={50}
              paddingAngle={0}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
            >
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index]} strokeWidth={0} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold text-gray-900 dark:text-white">{Math.round(value)}%</span>
        </div>
      </div>
      <span className="mt-2 text-sm font-medium text-gray-600 dark:text-gray-400">{label}</span>
    </div>
  );
};


// 安全访问数组长度的辅助函数
const safeLength = (array?: any[]): number => {
  return Array.isArray(array) ? array.length : 0;
};

export default function InstanceDetail() {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState('overview');
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [isEditParametersModalOpen, setIsEditParametersModalOpen] = useState(false);
  const [editedConfig, setEditedConfig] = useState<Record<string, string>>({});
  const [configurations, setConfigurations] = useState<InstanceConfigurationItem[]>([]);
  const [configLoading, setConfigLoading] = useState(false);
  const [configTotal, setConfigTotal] = useState(0);
  const [configPage, setConfigPage] = useState(1);
  const [configPageSize] = useState(10);
  const [configSearch, setConfigSearch] = useState('');
  const [configCategory, setConfigCategory] = useState('');
  const [configCategories] = useState([
    { value: '', label: '全部分类' },
    { value: 'connection', label: '连接设置' },
    { value: 'innodb', label: 'InnoDB引擎' },
    { value: 'buffer', label: '缓冲区' },
    { value: 'query', label: '查询执行' },
    { value: 'log', label: '日志' },
    { value: 'binlog', label: '二进制日志' },
    { value: 'replication', label: '复制' },
    { value: 'other', label: '其他' },
  ]);
  const [selectedInstance, setSelectedInstance] = useState<any>(null);
  const [instance, setInstance] = useState<any>(null);
  const [dbCredentials, setDbCredentials] = useState({
    username: '',
    password: ''
  });
  const [isCreateBackupModalOpen, setIsCreateBackupModalOpen] = useState(false);
  const [isBackupPolicyModalOpen, setIsBackupPolicyModalOpen] = useState(false);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [whitelist, setWhitelist] = useState<WhitelistItem[]>([]);
  const [whitelistLoading, setWhitelistLoading] = useState(false);
  const [isAddIPModalOpen, setIsAddIPModalOpen] = useState(false);
  const [newIPData, setNewIPData] = useState({ ip: '', type: 'whitelist' as const, description: '' });
  const [batchIPText, setBatchIPText] = useState('');
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [slowQueries, setSlowQueries] = useState<SlowQueryItem[]>([]);
  const [slowQueryLoading, setSlowQueryLoading] = useState(false);
  const [slowQueryDetail, setSlowQueryDetail] = useState<SlowQueryDetail | null>(null);
  const [isSlowQueryDetailOpen, setIsSlowQueryDetailOpen] = useState(false);
  const [isUpgradeDialogOpen, setIsUpgradeDialogOpen] = useState(false);
  const [isScaleDialogOpen, setIsScaleDialogOpen] = useState(false);
  const navigate = useNavigate();

  // 复制连接信息到剪贴板
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
      .then(() => toast.success(`${label}已复制到剪贴板`))
      .catch(() => toast.error('复制失败，请手动复制'));
  };

  const { startInstance, stopInstance, restartInstance, actionLoading } = useInstanceActions();

  // 处理实例操作
  const handleInstanceAction = async (action: string) => {
    if (!instance) return;

    switch (action) {
      case '启动':
        await startInstance(instance.id);
        break;
      case '停止':
        await stopInstance(instance.id);
        break;
      case '重启':
        await restartInstance(instance.id);
        break;
      default:
        toast.info(`实例操作: ${action} - 功能即将上线`);
    }
  };
  // 获取实例详情
  const instanceId = id;
  const { instance: fetchedInstance, loading, error, metrics, historicalMetrics, refreshMetrics } = useInstanceData(instanceId);

  // 同步从hook获取的实例数据到本地状态
  useEffect(() => {
    // 优先使用hook获取的数据
    if (fetchedInstance) {
      setInstance(fetchedInstance);
    }
  }, [fetchedInstance, loading, error]);

  // Fetch configurations when tab is active
  useEffect(() => {
    if (activeTab === 'configuration' && instance?.id) {
      loadConfigurations();
    }

    if (activeTab === 'backups' && instance?.id) {
      loadBackups();
    }

    if (activeTab === 'whitelist' && instance?.id) {
      loadWhitelist();
    }
  }, [activeTab, instance?.id, configPage, configSearch, configCategory]);

  const loadConfigurations = () => {
    if (!instance?.id) return;
    setConfigLoading(true);
    getInstanceConfigurations(instance.id, { page: configPage, size: configPageSize, search: configSearch, category: configCategory })
      .then((res: any) => {
        setConfigurations(res.items || []);
        setConfigTotal(res.total || 0);
      })
      .catch(err => {
        console.error("Failed to load configurations", err);
      })
      .finally(() => {
        setConfigLoading(false);
      });
  };

  const loadWhitelist = () => {
    if (!instance?.id) return;
    setWhitelistLoading(true);
    getInstanceWhitelist(instance.id)
      .then((res) => {
        setWhitelist(res?.items || []);
      })
      .catch(err => {
        console.error("Failed to load whitelist", err);
        setWhitelist([]);
      })
      .finally(() => {
        setWhitelistLoading(false);
      });
  };

  const loadSlowQueries = () => {
    if (!instance?.id) return;
    setSlowQueryLoading(true);
    getSlowQueries(instance.id, { timeRange: 'today', size: 10 })
      .then((res) => {
        setSlowQueries(res?.items || []);
      })
      .catch(err => {
        console.error("Failed to load slow queries", err);
        setSlowQueries([]);
      })
      .finally(() => {
        setSlowQueryLoading(false);
      });
  };

  const handleViewSlowQueryDetail = async (queryId: string) => {
    if (!instance?.id) return;
    try {
      const detail = await getSlowQueryDetail(instance.id, queryId);
      setSlowQueryDetail(detail);
      setIsSlowQueryDetailOpen(true);
    } catch (error) {
      toast.error('获取慢查询详情失败');
    }
  };

  // 加载性能监控页面的慢查询数据
  useEffect(() => {
    if (activeTab === 'performance' && instance?.id) {
      loadSlowQueries();
    }
  }, [activeTab, instance?.id]);

  const loadBackups = (silent = false) => {
    if (!instance?.id) return;
    if (!silent) setBackupsLoading(true);
    getBackups({ instanceId: instance.id })
      .then((res) => {
        setBackups(res.items || []);
      })
      .catch(err => {
        // console.error("Failed to load backups", err); // silent error on polling
        if (!silent) toast.error("加载备份列表失败");
      })
      .finally(() => {
        if (!silent) setBackupsLoading(false);
      });
  };

  // Poll for backups updating
  useEffect(() => {
    let interval: any;
    if (activeTab === 'backups' && instance?.id) {
      loadBackups(); // Initial load
      interval = setInterval(() => loadBackups(true), 5000);
    }
    return () => clearInterval(interval);
  }, [activeTab, instance?.id]);

  // 备份操作处理函数
  const handleRestoreBackup = async (backupId: string) => {
    if (!window.confirm('恢复备份将覆盖当前数据库数据，且实例在恢复期间不可用。确定要继续吗？')) {
      return;
    }

    if (!instance) return;

    try {
      toast.info(`正在恢复备份...`);
      await restoreBackup(backupId, { instanceId: instance.id });
      toast.success('备份恢复任务已提交，请留意实例状态');
    } catch (error) {
      console.error(error);
      toast.error('请求恢复备份失败');
    }
  };

  const handleDownloadBackup = (backupId: string) => {
    try {
      downloadBackup(backupId);
    } catch (error) {
      console.error(error);
      toast.error('下载请求失败');
    }
  };

  const handleDeleteBackup = async (backupId: string) => {
    if (!window.confirm('确定要删除此备份吗？此操作不可恢复。')) {
      return;
    }

    try {
      await deleteBackup(backupId);
      toast.success('备份已删除');
      loadBackups();
    } catch (error) {
      console.error(error);
      toast.error('删除备份失败');
    }
  };

  // 检查loading状态
  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500 dark:text-gray-400">加载实例详情中...</p>
        </div>
      </div>
    );
  }

  // 不再需要单独的错误页面，因为即使API失败也会在useInstanceData中设置模拟数据
  // 只在真正没有任何数据时显示加载状态
  if (loading && !instance) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500 dark:text-gray-400">加载实例详情中...</p>
        </div>
      </div>
    );
  }

  // 如果有错误信息，在控制台显示并给用户提示
  if (error) {
    console.warn('实例数据加载警告:', error);
  }

  // 使用实例数据
  if (!instance) return null;
  const displayInstance = instance;

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <div className="flex items-center">
            <button
              onClick={() => navigate('/instances')}
              className="mr-4 inline-flex items-center px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <i className="fa-solid fa-arrow-left mr-2"></i>
              返回列表
            </button>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white mr-3">{displayInstance.name}</h1>
            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${displayInstance.status === 'running' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' :
              'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
              }`}>
              {displayInstance.status === 'running' ? '运行中' : '已停止'}
            </span>
          </div>
          <p className="text-gray-500 dark:text-gray-400 mt-1">数据库实例详情与监控</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {displayInstance.status === 'running' ? (
            <>
              <button
                onClick={() => handleInstanceAction('重启')}
                className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                <i className="fa-solid fa-sync-alt mr-2"></i>
                重启
              </button>

              <button
                onClick={() => handleInstanceAction('停止')}
                className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                <i className="fa-solid fa-power-off mr-2"></i>
                停止
              </button>
            </>
          ) : (
            <button
              onClick={() => handleInstanceAction('启动')}
              className="inline-flex items-center px-3 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
            >
              <i className="fa-solid fa-play mr-2"></i>
              启动
            </button>
          )}



          {/* 升级为主从按钮 - 仅 standalone 实例显示 */}
          {displayInstance.status === 'running' && (displayInstance.type === 'standalone' || displayInstance.deployment?.mode === 'standalone') && (
            <button
              onClick={() => setIsUpgradeDialogOpen(true)}
              className="inline-flex items-center px-3 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500"
            >
              <i className="fa-solid fa-arrow-up mr-2"></i>
              升级为主从
            </button>
          )}

          {/* 升级规格/扩容按钮 */}
          {(displayInstance.status === 'running' || displayInstance.status === 'stopped') && (
            <button
              onClick={() => setIsScaleDialogOpen(true)}
              className="inline-flex items-center px-3 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              <i className="fa-solid fa-expand-arrows-alt mr-2"></i>
              升级规格
            </button>
          )}

          <button
            onClick={() => handleInstanceAction('更多')}
            className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            <i className="fa-solid fa-ellipsis-v"></i>
          </button>
        </div>
      </div>

      {/* 基本信息卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* 连接信息 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">连接信息</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">主机:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.connection?.host || '未知'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">端口:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.connection?.port || '未知'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">数据库:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.connection?.database || '未知'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">用户名:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.connection?.username || '未知'}</span>
            </div>
            <div className="flex space-x-2 mt-3">
              <button
                onClick={() => {
                  const connStr = `mysql -h ${displayInstance.connection?.host || '未知'} -P ${displayInstance.connection?.port || '未知'} -u ${displayInstance.connection?.username || '未知'} -D ${displayInstance.connection?.database || '未知'}`;
                  copyToClipboard(connStr, '连接命令');
                }}
                className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center justify-center px-3 py-1 border border-blue-200 dark:border-blue-800 rounded"
              >
                <i className="fa-solid fa-copy mr-1"></i>
                复制命令
              </button>
              <button
                onClick={() => {
                  try {
                    console.log('Connect button clicked');
                    toast.info('正在打开连接窗口...');

                    // 立即设置状态以显示模态框
                    setIsConnectModalOpen(true);
                    setSelectedInstance(displayInstance);
                    console.log('Connection modal should be visible now');

                    // 清除之前的连接信息
                    localStorage.removeItem('dbConnected');
                    localStorage.removeItem('connectedInstance');
                    localStorage.removeItem('dbCredentials');
                  } catch (error) {
                    console.error('Error opening connection modal:', error);
                    toast.error('无法打开连接窗口，请重试');
                  }
                }}
                className="text-xs text-white bg-blue-600 hover:bg-blue-700 flex items-center justify-center px-3 py-1 rounded transition-all duration-200 transform hover:scale-105"
                aria-label="连接数据库"
              >
                <i className="fa-solid fa-plug mr-1"></i>
                连接数据库
              </button>
            </div>
          </div>
        </div>

        {/* 配置信息 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">配置信息</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">CPU:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.cpu || 0} 核</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">内存:</span>
              <span className="font-medium text-gray-900 dark:text-white">
                {displayInstance.configuration?.memory ?
                  (displayInstance.configuration.memory > 128 ? `${displayInstance.configuration.memory} MB` : `${displayInstance.configuration.memory} GB`)
                  : '0 GB'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">存储:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.storage || '未知'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">数据库版本:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.version || '未知'}</span>
            </div>
          </div>
        </div>

        {/* 部署信息 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">部署信息</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">部署模式:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.deployment?.mode || displayInstance.type || '未知'}</span>
            </div>
            {displayInstance.type === '主备' && (
              <>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">角色:</span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {displayInstance.deployment?.role === 'master' ? '主库' : 
                     displayInstance.deployment?.role === 'slave' ? '从库' : 
                     displayInstance.deployment?.role || '未知'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">复制状态:</span>
                  <span className={`font-medium ${
                    displayInstance.deployment?.replicationStatus === 'normal' || displayInstance.deployment?.replicationStatus === '正常' 
                      ? 'text-green-600 dark:text-green-400' 
                      : 'text-yellow-600 dark:text-yellow-400'
                    }`}>
                    {displayInstance.deployment?.replicationStatus === 'normal' ? '正常' :
                     displayInstance.deployment?.replicationStatus || '同步中'}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">创建时间:</span>
              <span className="font-medium text-gray-900 dark:text-white">{displayInstance.created || '未知'}</span>
            </div>
          </div>
        </div>

        {/* 性能指标 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">当前性能</h3>
          <div className="space-y-2 text-sm">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500 dark:text-gray-400">CPU使用率</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {metrics?.cpuUsage ? `${Math.round(metrics.cpuUsage)}%` : (metrics?.cpu ? `${Math.round(metrics.cpu)}%` : '0%')}
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{
                    width: metrics?.cpuUsage ? `${Math.min(Math.round(metrics.cpuUsage), 100)}%` : (metrics?.cpu ? `${Math.min(Math.round(metrics.cpu), 100)}%` : '0%')
                  }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500 dark:text-gray-400">内存使用率</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {metrics?.memoryUsage ? `${Math.round(metrics.memoryUsage)}%` : (metrics?.memory ? `${Math.round(metrics.memory)}%` : '0%')}
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-green-600 h-2 rounded-full"
                  style={{
                    width: metrics?.memoryUsage ? `${Math.round(metrics.memoryUsage)}%` : (metrics?.memory ? `${Math.round(metrics.memory)}%` : '0%')
                  }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500 dark:text-gray-400">活跃连接</span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {metrics?.connections || '0'}
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-yellow-600 h-2 rounded-full"
                  style={{
                    width: metrics?.connections && displayInstance.configuration?.maxConnections
                      ? `${Math.min((metrics.connections / displayInstance.configuration.maxConnections) * 100, 100)}%`
                      : '0%'
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 标签页内容 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'overview'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              概览
            </button>
            <button
              onClick={() => setActiveTab('performance')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'performance'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              性能监控
            </button>
            <button
              onClick={() => setActiveTab('backups')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'backups'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              备份管理
            </button>
            <button
              onClick={() => setActiveTab('configuration')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'configuration'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              配置参数
            </button>
            <button
              onClick={() => setActiveTab('whitelist')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'whitelist'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              连接白名单
            </button>
          </div>
        </div>

        {/* 概览标签页 */}
        {activeTab === 'overview' && (
          <div className="p-6">
            {/* 资源使用率圆环图 */}
            <div className="mb-6 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
              <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                <h3 className="text-base font-medium text-gray-900 dark:text-white">资源使用率</h3>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-3 gap-8">
                  <UsageRingChart 
                    value={metrics?.cpuUsage || metrics?.cpu || 0} 
                    label="CPU使用率" 
                    color="#3b82f6" 
                  />
                  <UsageRingChart 
                    value={metrics?.memoryUsage || metrics?.memory || 0} 
                    label="内存使用率" 
                    color="#10b981" 
                  />
                  <UsageRingChart 
                    value={metrics?.diskUsage || 0} 
                    label="存储使用率" 
                    color="#f59e0b" 
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 性能趋势 */}
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">性能趋势 (过去24小时)</h3>
                </div>
                <div className="p-4">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={historicalMetrics}>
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
                        <Line
                          type="monotone"
                          dataKey="cpu"
                          stroke="#3b82f6"
                          strokeWidth={2}
                          dot={false}
                          name="CPU使用率(%)"
                        />
                        <Line
                          type="monotone"
                          dataKey="memory"
                          stroke="#10b981"
                          strokeWidth={2}
                          dot={false}
                          name="内存使用率(%)"
                        />
                        <Line
                          type="monotone"
                          dataKey="connections"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          dot={false}
                          name="连接数"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* QPS趋势 */}
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">QPS趋势 (过去24小时)</h3>
                </div>
                <div className="p-4">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={historicalMetrics}>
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
                        <Area
                          type="monotone"
                          dataKey="qps"
                          stroke="#8b5cf6"
                          fill="url(#colorQps)"
                          strokeWidth={2}
                        />
                        <defs>
                          <linearGradient id="colorQps" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8} />
                            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>

            {/* 主从复制信息 */}
            {displayInstance.type === '主备' && (
              <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
                <h3 className="text-base font-medium text-gray-900 dark:text-white mb-3">主从复制信息</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 mb-1">主库地址</p>
                    <p className="font-medium text-gray-900 dark:text-white">{displayInstance.connection?.host}:{displayInstance.connection?.port}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 mb-1">从库地址</p>
                    <p className="font-medium text-gray-900 dark:text-white">{displayInstance.replication?.slaveHost}:{displayInstance.connection?.port}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 mb-1">复制延迟</p>
                    <p className={`font-medium ${displayInstance.replication?.delay === '0秒' ? 'text-green-600 dark:text-green-400' : 'text-yellow-600 dark:text-yellow-400'
                      }`}>{displayInstance.replication?.delay}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 mb-1">最后同步时间</p>
                    <p className="font-medium text-gray-900 dark:text-white">{displayInstance.replication?.lastSync}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 mb-1">同步状态</p>
                    <p className={`font-medium ${displayInstance.replication?.status === '正常' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                      }`}>{displayInstance.replication?.status}</p>
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => handleInstanceAction('同步')}
                      className="text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                    >
                      <i className="fa-solid fa-sync-alt mr-1"></i>
                      立即同步
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 性能监控标签页 */}
        {activeTab === 'performance' && (
          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">CPU与内存使用率</h3>
                </div>
                <div className="p-4">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={historicalMetrics}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis dataKey="time" axisLine={false} tickLine={false} />
                        <YAxis axisLine={false} tickLine={false} />
                        <Tooltip />
                        <Line type="monotone" dataKey="cpu" stroke="#3b82f6" name="CPU使用率(%)" />
                        <Line type="monotone" dataKey="memory" stroke="#10b981" name="内存使用率(%)" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">连接数与QPS</h3>
                </div>
                <div className="p-4">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={historicalMetrics}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis dataKey="time" axisLine={false} tickLine={false} />
                        <YAxis axisLine={false} tickLine={false} />
                        <Tooltip />
                        <Line type="monotone" dataKey="connections" stroke="#f59e0b" name="连接数" />
                        <Line type="monotone" dataKey="qps" stroke="#8b5cf6" name="QPS" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">慢查询统计 (今日)</h3>
                  <button
                    onClick={loadSlowQueries}
                    className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400"
                  >
                    <i className="fa-solid fa-refresh mr-1"></i>刷新
                  </button>
                </div>
                <div className="p-4">
                  <div className="overflow-x-auto">
                    {slowQueryLoading ? (
                      <div className="flex justify-center p-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                      </div>
                    ) : (
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700/50">
                          <tr>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">SQL ID</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">执行次数</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">平均耗时(ms)</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">总耗时(ms)</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {slowQueries.length > 0 ? (
                            slowQueries.map((query) => (
                              <tr key={query.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white font-mono">{query.id}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{query.execCount.toLocaleString()}</td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                                  query.avgTime > 1000 ? 'text-red-600 dark:text-red-400' : 
                                  query.avgTime > 500 ? 'text-yellow-600 dark:text-yellow-400' : 
                                  'text-gray-500 dark:text-gray-400'
                                }`}>
                                  {query.avgTime.toFixed(0)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                  {query.totalTime.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <button 
                                    onClick={() => handleViewSlowQueryDetail(query.id)}
                                    className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                                  >
                                    查看详情
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                                <div className="flex flex-col items-center">
                                  <i className="fa-solid fa-check-circle text-4xl mb-3 text-green-400"></i>
                                  <p>暂无慢查询记录，数据库运行良好</p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 备份管理标签页 */}
        {activeTab === 'backups' && (
          <div className="p-6 space-y-6">
            {/* 备份操作栏 */}
            <div className="flex flex-wrap justify-between items-center gap-4">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">备份管理</h3>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setIsCreateBackupModalOpen(true)}
                  className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
                >
                  <i className="fa-solid fa-plus mr-2"></i>
                  创建备份
                </button>
                <button
                  onClick={() => setIsBackupPolicyModalOpen(true)}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all duration-200"
                >
                  <i className="fa-solid fa-cog mr-2"></i>
                  备份策略
                </button>
                <button
                  onClick={() => toast.info('备份日志功能即将上线')}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all duration-200"
                >
                  <i className="fa-solid fa-history mr-2"></i>
                  备份日志
                </button>
              </div>
            </div>

            {/* 备份状态概览 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">总备份数</p>
                <h4 className="text-xl font-bold text-gray-900 dark:text-white mt-1">{safeLength(backups)}</h4>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">可用备份</p>
                <h4 className="text-xl font-bold text-green-600 dark:text-green-400 mt-1">
                  {backups ? backups.filter(b => b.status === 'success').length : 0}
                </h4>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">最近备份</p>
                <h4 className="text-xl font-bold text-gray-900 dark:text-white mt-1">
                  {backups && safeLength(backups) > 0 ? backups[0].created : '无'}
                </h4>
              </div>
            </div>

            {/* 备份列表 */}
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
              <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                <h4 className="font-medium text-gray-900 dark:text-white">备份列表</h4>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fa-solid fa-search text-gray-400"></i>
                  </div>
                  <input
                    type="text"
                    placeholder="搜索备份..."
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-sm"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                {backupsLoading ? (
                  <div className="flex justify-center p-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">备份名称</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">类型</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">大小</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建时间</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">保留期限</th>
                        <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {backups.length > 0 ? (
                        backups.map((backup) => (
                          <tr key={backup.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{backup.name}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                              {backup.type === 'full' ? '全量备份' : backup.type === 'incremental' ? '增量备份' : '日志备份'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${backup.status === 'success' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' :
                                backup.status === 'creating' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300' :
                                  'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
                                }`}>
                                {backup.status === 'success' ? '成功' :
                                  backup.status === 'creating' ? '进行中' : '失败'}
                              </span>

                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{backup.size}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{backup.created}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                              {backup.retention || '永久'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                              <div className="flex justify-end space-x-2">
                                <button
                                  onClick={() => handleRestoreBackup(backup.id)}
                                  className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 p-1"
                                  title="恢复备份"
                                  disabled={backup.status !== 'success'}
                                >
                                  <i className="fa-solid fa-undo"></i>
                                </button>
                                <button
                                  onClick={() => handleDownloadBackup(backup.id)}
                                  className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 p-1"
                                  title="下载备份"
                                  disabled={backup.status !== 'success'}
                                >
                                  <i className="fa-solid fa-download"></i>
                                </button>
                                <button
                                  onClick={() => handleDeleteBackup(backup.id)}
                                  className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 p-1"
                                  title="删除备份"
                                >
                                  <i className="fa-solid fa-trash-alt"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                            <div className="flex flex-col items-center">
                              <i className="fa-solid fa-database text-4xl mb-3 text-gray-300 dark:text-gray-600"></i>
                              <p>暂无备份记录</p>
                              <button
                                onClick={() => setIsCreateBackupModalOpen(true)}
                                className="mt-2 text-blue-600 hover:underline text-sm"
                              >
                                立即创建备份
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
                <div className="text-sm text-gray-500 dark:text-gray-400">
                  显示 {safeLength(backups)} 个备份中的 1 至 {safeLength(backups)}
                </div>
                <div className="flex space-x-2">
                  <button className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed" disabled>
                    <i className="fa-solid fa-chevron-left"></i>
                  </button>
                  <button className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed" disabled>
                    <i className="fa-solid fa-chevron-right"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 配置参数标签页 */}
        {activeTab === 'configuration' && (
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">基本配置</h3>
                </div>
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">数据库版本</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.version || '未知'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">字符集</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.characterSet || 'utf8mb4'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">排序规则</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.collation || 'utf8mb4_general_ci'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">最大连接数</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.maxConnections || 151}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">资源配置</h3>
                </div>
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">CPU</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.cpu || 0} 核</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">内存</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.configuration?.memory || 0} GB</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">存储</p>
                      <p className="font-medium text-gray-900 dark:text-white">{displayInstance.storage || '未知'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">IOPS</p>
                      <p className="font-medium text-gray-900 dark:text-white">1000</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 参数配置表格 */}
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
              <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="flex flex-wrap justify-between items-center gap-4">
                  <h3 className="text-base font-medium text-gray-900 dark:text-white">参数配置 ({configTotal}个参数)</h3>
                  <div className="flex flex-wrap gap-3">
                    {/* 搜索框 */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="搜索参数名或描述..."
                        value={configSearch}
                        onChange={(e) => { setConfigSearch(e.target.value); setConfigPage(1); }}
                        className="pl-9 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white w-64"
                      />
                      <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                    </div>
                    {/* 分类过滤 */}
                    <select
                      value={configCategory}
                      onChange={(e) => { setConfigCategory(e.target.value); setConfigPage(1); }}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {configCategories.map(cat => (
                        <option key={cat.value} value={cat.value}>{cat.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                {configLoading ? (
                  <div className="flex justify-center p-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">参数名</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">当前值</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">默认值</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">说明</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">生效方式</th>
                        <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {configurations.length > 0 ? (
                        configurations.map((config) => (
                          <tr key={config.name} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white font-mono">{config.name}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600 dark:text-blue-400 font-mono">{config.current}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 font-mono">{config.default}</td>
                            <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 max-w-xs truncate" title={config.description}>{config.description}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              {config.mode === 'restart' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
                                  重启生效
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                                  动态生效
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                              <button
                                onClick={() => {
                                  setEditedConfig({ [config.name]: config.current });
                                  setIsEditParametersModalOpen(true);
                                }}
                                className="text-blue-600 dark:text-blue-400 hover:text-blue-800"
                              >
                                <i className="fa-solid fa-edit"></i>
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                            {configSearch || configCategory ? '没有找到匹配的参数' : '暂无配置数据'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
              {/* 分页 */}
              {configTotal > configPageSize && (
                <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    共 {configTotal} 个参数，第 {configPage} / {Math.ceil(configTotal / configPageSize)} 页
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => setConfigPage(p => Math.max(1, p - 1))}
                      disabled={configPage === 1}
                      className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fa-solid fa-chevron-left"></i>
                    </button>
                    <button
                      onClick={() => setConfigPage(p => Math.min(Math.ceil(configTotal / configPageSize), p + 1))}
                      disabled={configPage >= Math.ceil(configTotal / configPageSize)}
                      className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fa-solid fa-chevron-right"></i>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 参数编辑模态框 */}
            {isEditParametersModalOpen && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md">
                  <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white">修改参数</h3>
                    <button
                      onClick={() => setIsEditParametersModalOpen(false)}
                      className="text-gray-400 hover:text-gray-500"
                    >
                      <i className="fa-solid fa-times"></i>
                    </button>
                  </div>
                  <div className="p-6 space-y-4">
                    {Object.entries(editedConfig).map(([name, value]) => {
                      const configItem = configurations.find(c => c.name === name);
                      const isOnOff = name.includes('log') || name.includes('deadlock');
                      return (
                        <div key={name}>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 font-mono">
                            {name}
                          </label>
                          {isOnOff ? (
                            <select
                              value={value}
                              onChange={(e) => setEditedConfig({ ...editedConfig, [name]: e.target.value })}
                              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                            >
                              <option value="ON">ON</option>
                              <option value="OFF">OFF</option>
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={value}
                              onChange={(e) => setEditedConfig({ ...editedConfig, [name]: e.target.value })}
                              className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono"
                            />
                          )}
                          {configItem && (
                            <>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                默认值: {configItem.default}
                              </p>
                              <p className="text-xs text-gray-400 mt-1">{configItem.description}</p>
                              <p className="text-xs mt-1">
                                {configItem.mode === 'restart' ? (
                                  <span className="text-red-600 dark:text-red-400">⚠️ 需要重启实例才能生效</span>
                                ) : (
                                  <span className="text-green-600 dark:text-green-400">✓ 动态生效，无需重启</span>
                                )}
                              </p>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
                    <button
                      onClick={() => setIsEditParametersModalOpen(false)}
                      className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      取消
                    </button>
                    <button
                      onClick={() => {
                        if (instance?.id && editedConfig) {
                          updateInstanceConfigurations(instance.id, editedConfig)
                            .then(() => {
                              toast.success('参数修改成功');
                              setIsEditParametersModalOpen(false);
                              loadConfigurations();
                            })
                            .catch(err => {
                              console.error(err);
                              toast.error('修改参数失败');
                            });
                        }
                      }}
                      className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      保存修改
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
        }

        {/* 连接白名单标签页 */}
        {activeTab === 'whitelist' && (
          <div className="p-6 space-y-6">
            {/* 操作栏 */}
            <div className="flex flex-wrap justify-between items-center gap-4">
              <div>
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">IP访问控制</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">管理允许或禁止连接数据库的IP地址</p>
              </div>
              <button
                onClick={() => {
                  setNewIPData({ ip: '', type: 'whitelist', description: '' });
                  setBatchIPText('');
                  setIsBatchMode(false);
                  setIsAddIPModalOpen(true);
                }}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
              >
                <i className="fa-solid fa-plus mr-2"></i>
                添加IP
              </button>
            </div>

            {/* 统计卡片 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">白名单数量</p>
                <h4 className="text-xl font-bold text-green-600 dark:text-green-400 mt-1">
                  {whitelist.filter(w => w.type === 'whitelist').length}
                </h4>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">黑名单数量</p>
                <h4 className="text-xl font-bold text-red-600 dark:text-red-400 mt-1">
                  {whitelist.filter(w => w.type === 'blacklist').length}
                </h4>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-100 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">总规则数</p>
                <h4 className="text-xl font-bold text-gray-900 dark:text-white mt-1">{whitelist.length}</h4>
              </div>
            </div>

            {/* 提示信息 */}
            <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
              <div className="flex">
                <i className="fa-solid fa-info-circle text-blue-500 mt-0.5 mr-3"></i>
                <div className="text-sm text-blue-700 dark:text-blue-300">
                  <p className="font-medium">访问控制说明</p>
                  <ul className="mt-1 list-disc list-inside space-y-1 text-blue-600 dark:text-blue-400">
                    <li>白名单：只有列表中的IP可以连接数据库</li>
                    <li>黑名单：列表中的IP将被禁止连接</li>
                    <li>支持单个IP（如 192.168.1.100）或CIDR格式（如 192.168.1.0/24）</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* IP列表 */}
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
              <div className="overflow-x-auto">
                {whitelistLoading ? (
                  <div className="flex justify-center p-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">IP地址</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">类型</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">备注</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建者</th>
                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建时间</th>
                        <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {whitelist.length > 0 ? (
                        whitelist.map((item) => (
                          <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white font-mono">{item.ip}</td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                item.type === 'whitelist' 
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' 
                                  : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
                              }`}>
                                {item.type === 'whitelist' ? '白名单' : '黑名单'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.description || '-'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.creator || '-'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.createdAt}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                              <button
                                onClick={async () => {
                                  if (!window.confirm(`确定要删除IP ${item.ip} 吗？`)) return;
                                  try {
                                    await deleteWhitelistItem(instance.id, item.id);
                                    toast.success('删除成功');
                                    loadWhitelist();
                                  } catch (error) {
                                    toast.error('删除失败');
                                  }
                                }}
                                className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300"
                              >
                                <i className="fa-solid fa-trash-alt"></i>
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                            <div className="flex flex-col items-center">
                              <i className="fa-solid fa-shield-alt text-4xl mb-3 text-gray-300 dark:text-gray-600"></i>
                              <p>暂无IP访问规则</p>
                              <button
                                onClick={() => setIsAddIPModalOpen(true)}
                                className="mt-2 text-blue-600 hover:underline text-sm"
                              >
                                添加第一条规则
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 添加IP模态框 */}
        {isAddIPModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-lg">
              <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">添加IP访问规则</h3>
              </div>
              <div className="p-6 space-y-4">
                {/* 切换单个/批量模式 */}
                <div className="flex space-x-4 mb-4">
                  <button
                    onClick={() => setIsBatchMode(false)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg ${!isBatchMode 
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' 
                      : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                  >
                    单个添加
                  </button>
                  <button
                    onClick={() => setIsBatchMode(true)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg ${isBatchMode 
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' 
                      : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                  >
                    批量添加
                  </button>
                </div>

                {!isBatchMode ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      IP地址 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={newIPData.ip}
                      onChange={(e) => setNewIPData({ ...newIPData, ip: e.target.value })}
                      placeholder="如 192.168.1.100 或 192.168.1.0/24"
                      className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      IP地址列表 <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={batchIPText}
                      onChange={(e) => setBatchIPText(e.target.value)}
                      placeholder="每行一个IP地址，如：&#10;192.168.1.100&#10;192.168.1.0/24&#10;10.0.0.1"
                      rows={5}
                      className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">类型</label>
                  <select
                    value={newIPData.type}
                    onChange={(e) => setNewIPData({ ...newIPData, type: e.target.value as 'whitelist' | 'blacklist' })}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="whitelist">白名单（允许连接）</option>
                    <option value="blacklist">黑名单（禁止连接）</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">备注</label>
                  <input
                    type="text"
                    value={newIPData.description}
                    onChange={(e) => setNewIPData({ ...newIPData, description: e.target.value })}
                    placeholder="可选，如：办公室网络"
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
                <button
                  onClick={() => setIsAddIPModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    try {
                      if (isBatchMode) {
                        const ips = batchIPText.split('\n').map(ip => ip.trim()).filter(ip => ip);
                        if (ips.length === 0) {
                          toast.error('请输入至少一个IP地址');
                          return;
                        }
                        const result = await batchAddToWhitelist(instance.id, {
                          ips,
                          type: newIPData.type,
                          description: newIPData.description
                        });
                        toast.success(`成功添加 ${result.added} 个IP${result.skipped > 0 ? `，跳过 ${result.skipped} 个重复` : ''}`);
                        if (result.invalidIPs?.length > 0) {
                          toast.warning(`无效IP: ${result.invalidIPs.join(', ')}`);
                        }
                      } else {
                        if (!newIPData.ip.trim()) {
                          toast.error('请输入IP地址');
                          return;
                        }
                        await addIPToWhitelist(instance.id, newIPData);
                        toast.success('添加成功');
                      }
                      setIsAddIPModalOpen(false);
                      loadWhitelist();
                    } catch (error: any) {
                      toast.error(error.response?.data?.message || '添加失败');
                    }
                  }}
                  className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  确定添加
                </button>
              </div>
            </div>
          </div>
        )}
      </div >

      {/* 数据库连接模态框 */}
      {
        isConnectModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4" onClick={() => setIsConnectModalOpen(false)}>
            {/* ... existing connect modal content ... */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md" onClick={e => e.stopPropagation()}>
              {/* ... (keep existing content or use shared component if refactored, but here just wrapping keeping it simple) ... */}
              {/* Re-using existing modal code structure for brevity in replacement if possible, but easier to just close the div properly */}
              <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">连接数据库实例</h3>
                <button
                  onClick={() => setIsConnectModalOpen(false)}
                  className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
                >
                  <i className="fa-solid fa-times"></i>
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                    连接到实例: <span className="font-medium text-gray-900 dark:text-white">{selectedInstance?.name || ''}</span>
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    用户名 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={dbCredentials.username}
                    onChange={(e) => setDbCredentials({ ...dbCredentials, username: e.target.value })}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    aria-required="true"
                    placeholder="输入数据库用户名"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    密码 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={dbCredentials.password}
                    onChange={(e) => setDbCredentials({ ...dbCredentials, password: e.target.value })}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    aria-required="true"
                    placeholder="输入数据库密码"
                  />
                </div>
              </div>
              <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
                <button
                  onClick={() => setIsConnectModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    try {
                      // 验证用户名和密码
                      if (!dbCredentials.username || !dbCredentials.password) {
                        toast.error("请输入用户名和密码");
                        return;
                      }

                      if (!selectedInstance) {
                        toast.error("未选择数据库实例");
                        return;
                      }

                      // 显示连接中状态
                      toast.info(`正在连接到 ${selectedInstance.name}...`, { duration: 800 });

                      // 模拟连接延迟
                      await new Promise(resolve => setTimeout(resolve, 800));

                      // 保存连接状态
                      localStorage.setItem('dbConnected', 'true');
                      localStorage.setItem('connectedInstance', JSON.stringify(selectedInstance));
                      localStorage.setItem('dbCredentials', JSON.stringify(dbCredentials));
                      localStorage.setItem('connectionTimestamp', new Date().toISOString());

                      toast.success(`成功连接到实例 ${selectedInstance.name}`);
                      setIsConnectModalOpen(false);
                      navigate('/sql-workbench');

                    } catch (error) {
                      console.error('数据库连接错误:', error);
                      toast.error(`连接失败: ${error instanceof Error ? error.message : '未知错误'}`);
                    }
                  }}
                  className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  连接
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* 备份模态框 */}
      {
        instance && (
          <>
            <CreateBackupModal
              isOpen={isCreateBackupModalOpen}
              onClose={() => setIsCreateBackupModalOpen(false)}
              onSuccess={() => {
                // 刷新备份列表
                if (activeTab === 'backups') {
                  getBackups({ instanceId: instance.id }).then(res => setBackups(res.items));
                }
              }}
              instanceId={instance.id}
            />
            <BackupPolicyModal
              isOpen={isBackupPolicyModalOpen}
              onClose={() => setIsBackupPolicyModalOpen(false)}
              instanceId={instance.id}
            />
          </>
        )
      }

      {/* 慢查询详情模态框 */}
      {isSlowQueryDetailOpen && slowQueryDetail && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">慢查询详情</h3>
              <button
                onClick={() => setIsSlowQueryDetailOpen(false)}
                className="text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* 基本信息 */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">SQL ID</p>
                  <p className="font-mono text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.id}</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">执行次数</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.execCount.toLocaleString()}</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">平均耗时</p>
                  <p className={`text-sm font-medium ${slowQueryDetail.avgTime > 1000 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>
                    {slowQueryDetail.avgTime.toFixed(2)} ms
                  </p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">最大耗时</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.maxTime.toFixed(2)} ms</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">总耗时</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.totalTime.toLocaleString(undefined, { maximumFractionDigits: 0 })} ms</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">平均返回行数</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.avgRowsSent.toFixed(0)}</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">平均扫描行数</p>
                  <p className={`text-sm font-medium ${slowQueryDetail.avgRowsExam > 10000 ? 'text-yellow-600' : 'text-gray-900 dark:text-white'}`}>
                    {slowQueryDetail.avgRowsExam.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg">
                  <p className="text-xs text-gray-500 dark:text-gray-400">数据库</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{slowQueryDetail.databaseName || '-'}</p>
                </div>
              </div>

              {/* SQL语句 */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">SQL模板</h4>
                <pre className="bg-gray-900 text-green-400 p-4 rounded-lg text-sm overflow-x-auto font-mono">
                  {slowQueryDetail.fullSql || slowQueryDetail.sqlText}
                </pre>
              </div>

              {/* 示例SQL */}
              {slowQueryDetail.exampleSql && (
                <div>
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">示例SQL</h4>
                  <pre className="bg-gray-900 text-blue-400 p-4 rounded-lg text-sm overflow-x-auto font-mono">
                    {slowQueryDetail.exampleSql}
                  </pre>
                </div>
              )}

              {/* 时间信息 */}
              <div className="flex gap-6 text-sm">
                <div>
                  <span className="text-gray-500 dark:text-gray-400">首次出现: </span>
                  <span className="text-gray-900 dark:text-white">{slowQueryDetail.firstSeen}</span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-gray-400">最后出现: </span>
                  <span className="text-gray-900 dark:text-white">{slowQueryDetail.lastSeen}</span>
                </div>
              </div>

              {/* 优化建议 */}
              {slowQueryDetail.suggestions && slowQueryDetail.suggestions.length > 0 && (
                <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                  <h4 className="text-sm font-medium text-yellow-800 dark:text-yellow-300 mb-2 flex items-center">
                    <i className="fa-solid fa-lightbulb mr-2"></i>
                    优化建议
                  </h4>
                  <ul className="space-y-1">
                    {slowQueryDetail.suggestions.map((suggestion, index) => (
                      <li key={index} className="text-sm text-yellow-700 dark:text-yellow-400 flex items-start">
                        <i className="fa-solid fa-chevron-right mr-2 mt-1 text-xs"></i>
                        {suggestion}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end">
              <button
                onClick={() => setIsSlowQueryDetailOpen(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 升级对话框 */}
      <UpgradeDialog
        isOpen={isUpgradeDialogOpen}
        onClose={() => setIsUpgradeDialogOpen(false)}
        instanceId={displayInstance.id}
        instanceName={displayInstance.name}
        masterCpu={displayInstance.configuration?.cpu || 2}
        masterMemory={(displayInstance.configuration?.memory || 2) * 1024}
        masterStorage={displayInstance.storage ? parseInt(displayInstance.storage) * 1024 * 1024 * 1024 : 10737418240}
        onSuccess={() => {
          toast.success('升级任务已创建，请在任务列表中查看进度');
          // 刷新实例数据
          window.location.reload();
        }}
      />

      {/* 规格升级/扩容对话框 */}
      <ScaleDialog
        instanceId={displayInstance.id}
        isOpen={isScaleDialogOpen}
        onClose={() => setIsScaleDialogOpen(false)}
        onSuccess={() => {
          // 刷新实例数据
          window.location.reload();
        }}
      />

      {/* 复制状态组件 - 仅从库显示 */}
      {displayInstance.type === 'master-slave' && displayInstance.deployment?.role === 'slave' && (
        <div className="mt-6">
          <ReplicationStatus
            instanceId={displayInstance.id}
            instanceName={displayInstance.name}
            isSlave={true}
            onDetach={() => {
              toast.success('主从关系已解除');
              window.location.reload();
            }}
          />
        </div>
      )}
    </div >
  );
}
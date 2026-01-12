import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { getInstances, createInstance, instanceAction, deleteInstance, Instance } from '@/api/instanceService';
import { UpgradeDialog, TopologyView } from '@/components/instances';
import { getReplicationRelations } from '@/api/upgradeService';

// 删除进度状态
interface DeleteProgress {
  isDeleting: boolean;
  instanceName: string;
  isMasterSlave: boolean;
  progress: number;
  currentStep: string;
  steps: string[];
}



export default function Instances() {
  const [searchTerm, setSearchTerm] = useState('');
  const [instances, setInstances] = useState<Instance[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isUpgradeDialogOpen, setIsUpgradeDialogOpen] = useState(false);
  const [upgradeInstance, setUpgradeInstance] = useState<Instance | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    type: '单机' as '单机' | '主备',
    version: '8.0',
    storage: '50',
    cpu: '2',
    memory: '2', // 默认 2GB
    rootPassword: '',
    charset: 'utf8mb4',
    collation: 'utf8mb4_general_ci'
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('list');
  const [replicationRelations, setReplicationRelations] = useState<any[]>([]);
  
  // 删除进度状态
  const [deleteProgress, setDeleteProgress] = useState<DeleteProgress>({
    isDeleting: false,
    instanceName: '',
    isMasterSlave: false,
    progress: 0,
    currentStep: '',
    steps: []
  });

  // 获取实例列表
  const fetchInstances = async () => {
    try {
      setIsLoading(true);
      // 类型断言：虽然定义返回AxiosResponse，但拦截器处理后实际返回的是数据
      const data = await getInstances({ page: 1, size: 100 }) as any as { items: Instance[]; total: number };
      // 适配后端返回的数据结构，确保所有必要字段都有值
      const adaptedInstances = data.items.map(inst => ({
        ...inst,
        // 如果后端没有返回type，默认为单机
        type: inst.type || '单机',
        // 确保storage包含GB单位用于显示，或者如果是纯数字则添加
        storage: inst.storage?.toString().includes('GB') ? inst.storage : `${inst.storage}GB`
      }));
      setInstances(adaptedInstances as Instance[]);
      
      // 获取复制关系
      try {
        const relations = await getReplicationRelations() as any;
        setReplicationRelations(relations || []);
      } catch {
        setReplicationRelations([]);
      }
    } catch (error) {
      console.error('Failed to load instances:', error);
      toast.error('加载实例数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  // 单独获取复制关系（用于定时刷新）
  const fetchReplicationRelations = async () => {
    try {
      const relations = await getReplicationRelations() as any;
      setReplicationRelations(relations || []);
    } catch {
      // 静默失败，不影响用户体验
    }
  };

  useEffect(() => {
    fetchInstances();
  }, []);

  // 拓扑视图自动刷新（每30秒刷新一次复制状态）
  useEffect(() => {
    if (activeTab !== 'topology') return;
    
    const interval = setInterval(() => {
      fetchReplicationRelations();
    }, 30000); // 30秒

    return () => clearInterval(interval);
  }, [activeTab]);

  // 保存实例数据到本地存储


  // 表单变更处理
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // 清除对应字段的错误
    if (formErrors[name]) {
      setFormErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  // 表单验证
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    const nameRegex = /^[a-z0-9-]+$/;

    if (!formData.name.trim()) {
      errors.name = '实例名称不能为空';
    } else if (!nameRegex.test(formData.name)) {
      errors.name = '实例名称只能包含小写字母、数字和连字符';
    } else if (instances.some(inst => inst.name === formData.name)) {
      errors.name = '此实例名称已存在';
    }

    const storage = typeof formData.storage === 'string' ? parseInt(formData.storage) : formData.storage;
    if (isNaN(storage) || storage < 10 || storage > 500) {
      errors.storage = '存储大小必须在10-500GB之间';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 处理创建实例
  const handleCreateInstance = async () => {
    if (!validateForm()) return;

    const isMasterSlave = formData.type === '主备';

    try {
      setIsCreateModalOpen(false);
      toast.info(`正在创建实例: ${formData.name}`);

      await createInstance({
        name: formData.name,
        type: formData.type,
        version: formData.version,
        storage: typeof formData.storage === 'string' ? parseInt(formData.storage) * 1024 * 1024 * 1024 : formData.storage,
        cpu: parseInt(formData.cpu),
        memory: parseInt(formData.memory), // 前端已经是 GB，后端 handler 会处理转字节或保持 GB
        rootPassword: formData.rootPassword,
        charset: formData.charset,
        collation: formData.collation
      });

      if (isMasterSlave) {
        toast.success(`主库 ${formData.name} 创建成功，备库正在后台创建中（约需30-60秒）`);
        // 主备模式下，启动定时刷新以显示备库创建进度
        const refreshInterval = setInterval(() => {
          fetchInstances();
        }, 5000); // 每5秒刷新一次
        
        // 60秒后停止自动刷新
        setTimeout(() => {
          clearInterval(refreshInterval);
          fetchInstances(); // 最后刷新一次
        }, 60000);
      } else {
        toast.success(`实例 ${formData.name} 创建任务已提交`);
      }
      
      // 刷新列表
      fetchInstances();
    } catch (error) {
      console.error('Create instance failed:', error);
      toast.error(`实例创建失败`);
      // 重新打开模态框以便用户重试
      setIsCreateModalOpen(true);
    }

    // 重置表单
    setFormData({
      name: '',
      type: '单机',
      version: '8.0',
      storage: '50',
      cpu: '2',
      memory: '2',
      rootPassword: '',
      charset: 'utf8mb4',
      collation: 'utf8mb4_general_ci'
    });
  };

  // 处理实例操作
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(null);
  const [dbCredentials, setDbCredentials] = useState({
    username: '',
    password: ''
  });

  const handleInstanceAction = async (instanceId: string, action: 'start' | 'stop' | 'restart' | 'delete' | 'connect') => {
    if (action === 'connect') {
      const instance = instances.find(inst => inst.id === instanceId);
      if (instance) {
        setSelectedInstance(instance);
        setDbCredentials({ username: '', password: '' });
        setIsConnectModalOpen(true);
      }
      return;
    }

    const instance = instances.find(inst => inst.id === instanceId);
    if (!instance) return;

    if (action === 'delete') {
      const isMasterSlave = instance.type === '主备' || instance.type === 'master-slave';
      const deleteMessage = isMasterSlave 
        ? `确定要删除实例 ${instance.name} 吗？\n\n注意：这是主备实例，删除后将同时删除关联的主库和所有备库。此操作不可恢复。`
        : `确定要删除实例 ${instance.name} 吗？此操作不可恢复。`;
      
      if (window.confirm(deleteMessage)) {
        // 设置删除进度状态
        const steps = isMasterSlave 
          ? ['停止从库容器', '删除从库容器', '停止主库容器', '删除主库容器', '清理数据库记录', '完成']
          : ['停止容器', '删除容器', '清理数据库记录', '完成'];
        
        setDeleteProgress({
          isDeleting: true,
          instanceName: instance.name,
          isMasterSlave,
          progress: 0,
          currentStep: steps[0],
          steps
        });

        // 模拟进度更新
        const totalSteps = steps.length;
        let currentStepIndex = 0;
        
        const progressInterval = setInterval(() => {
          currentStepIndex++;
          if (currentStepIndex < totalSteps - 1) {
            setDeleteProgress(prev => ({
              ...prev,
              progress: Math.round((currentStepIndex / (totalSteps - 1)) * 100),
              currentStep: steps[currentStepIndex]
            }));
          }
        }, isMasterSlave ? 2000 : 1500); // 主备实例每步2秒，单机每步1.5秒

        try {
          // 调用专门的删除API
          await deleteInstance(instanceId);
          
          // 清除进度定时器
          clearInterval(progressInterval);
          
          // 设置完成状态
          setDeleteProgress(prev => ({
            ...prev,
            progress: 100,
            currentStep: '完成'
          }));
          
          // 延迟关闭进度对话框
          setTimeout(() => {
            setDeleteProgress(prev => ({ ...prev, isDeleting: false }));
            toast.success(isMasterSlave 
              ? `实例 ${instance.name} 及其关联实例删除成功`
              : `实例 ${instance.name} 删除成功`
            );
          }, 500);
          
          // 刷新列表
          await fetchInstances();
          if (isMasterSlave) {
            setTimeout(() => fetchInstances(), 1000);
          }
        } catch (error) {
          clearInterval(progressInterval);
          setDeleteProgress(prev => ({ ...prev, isDeleting: false }));
          toast.error('删除实例失败');
          fetchInstances();
        }
      }
      return;
    }

    try {
      await instanceAction(instanceId, action);
      toast.success(`实例 ${instance.name} ${action === 'start' ? '启动' : action === 'stop' ? '停止' : '重启'}命令已发送`);
      // 刷新状态，或者等待一段时间后刷新
      setTimeout(fetchInstances, 1000);
    } catch (error) {
      console.error(`Instance action ${action} failed:`, error);
      toast.error(`实例操作失败`);
    }
  };

  // 过滤实例列表
  const filteredInstances = instances.filter(instance =>
    instance.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // 将实例按主从关系分组排序
  const sortedInstances = (() => {
    const masters: Instance[] = [];
    const slaves: Map<string, Instance[]> = new Map();
    const standalone: Instance[] = [];

    // 分类实例
    filteredInstances.forEach(inst => {
      if (inst.masterId) {
        // 从库
        const slaveList = slaves.get(inst.masterId) || [];
        slaveList.push(inst);
        slaves.set(inst.masterId, slaveList);
      } else if (inst.type === '主备') {
        // 主库（主备类型且没有masterId）
        masters.push(inst);
      } else {
        // 单机实例
        standalone.push(inst);
      }
    });

    // 组装结果：单机实例 + 主从组（主库后跟从库）
    const result: Array<Instance & { isSlave?: boolean; slaveCreating?: boolean; slaveCount?: number }> = [];
    
    // 先添加单机实例
    standalone.forEach(inst => result.push(inst));
    
    // 添加主从组
    masters.forEach(master => {
      const slaveList = slaves.get(master.id) || [];
      // 检查是否有备库正在创建中
      const creatingSlaves = slaveList.filter(s => s.status === 'creating');
      const hasCreatingSlave = creatingSlaves.length > 0;
      // 如果是主备模式但没有从库，说明备库还在创建中
      const slaveCreating = hasCreatingSlave || (master.type === '主备' && slaveList.length === 0);
      
      result.push({ ...master, slaveCreating, slaveCount: slaveList.length });
      slaveList.forEach(slave => result.push({ ...slave, isSlave: true }));
      slaves.delete(master.id);
    });

    // 添加孤立的从库（主库可能被过滤掉了）
    slaves.forEach(slaveList => {
      slaveList.forEach(slave => result.push({ ...slave, isSlave: true }));
    });

    return result;
  })();

  // 获取实例状态样式
  const getStatusClass = (status: string) => {
    switch (status) {
      case 'running':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'stopped':
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
      case 'creating':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
      case 'error':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    }
  };

  // 获取状态文本
  const getStatusText = (status: string) => {
    switch (status) {
      case 'running':
        return '运行中';
      case 'stopped':
        return '已停止';
      case 'creating':
        return '创建中';
      case 'error':
        return '错误';
      default:
        return status;
    }
  };

  // 计算概览统计数据（主备实例作为一个整体，不单独计算从库）
  const masterInstances = instances.filter(inst => !inst.masterId); // 排除从库
  const stats = {
    total: masterInstances.length, // 只统计主库和单机实例
    running: masterInstances.filter(inst => inst.status === 'running').length,
    stopped: masterInstances.filter(inst => inst.status === 'stopped').length,
    error: masterInstances.filter(inst => inst.status === 'error').length,
    single: masterInstances.filter(inst => inst.type === '单机' || inst.type === 'standalone').length,
    cluster: masterInstances.filter(inst => inst.type === '主备' || inst.type === 'master-slave').length,
    // 存储统计包含所有实例（主库+从库）
    totalStorage: instances.reduce((sum, inst) => {
      const storageStr = String(inst.storage || '0').replace('GB', '');
      const storageNum = parseInt(storageStr);
      return sum + (isNaN(storageNum) ? 0 : storageNum);
    }, 0)
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500 dark:text-gray-400">加载实例数据中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">实例管理</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">管理和监控您的数据库实例</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
          >
            <i className="fa-solid fa-plus mr-2"></i>
            创建新实例
          </button>
        </div>
      </div>

      {/* 标签页切换 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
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
              onClick={() => setActiveTab('list')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'list'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              实例列表
            </button>
            <button
              onClick={() => setActiveTab('topology')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'topology'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              <i className="fa-solid fa-sitemap mr-2"></i>
              拓扑视图
            </button>
          </div>
        </div>

        {/* 拓扑视图 */}
        {activeTab === 'topology' && (
          <div className="p-6">
            <TopologyView 
              instances={instances.map(inst => ({
                id: inst.id,
                name: inst.name,
                type: inst.type,
                status: inst.status,
              }))}
              relations={replicationRelations}
            />
          </div>
        )}

        {/* 概览页面 */}
        {activeTab === 'overview' && (
          <div className="p-6">
            {/* 统计卡片 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">总实例数</p>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.total}</h3>
                  </div>
                  <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                    <i className="fa-solid fa-database text-blue-600 dark:text-blue-400 text-xl"></i>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">运行中实例</p>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.running}</h3>
                  </div>
                  <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
                    <i className="fa-solid fa-check-circle text-green-600 dark:text-green-400 text-xl"></i>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">总存储使用</p>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.totalStorage}GB</h3>
                  </div>
                  <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                    <i className="fa-solid fa-hdd text-purple-600 dark:text-purple-400 text-xl"></i>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow duration-300">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">异常实例</p>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.error}</h3>
                  </div>
                  <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
                    <i className="fa-solid fa-exclamation-circle text-red-600 dark:text-red-400 text-xl"></i>
                  </div>
                </div>
              </div>
            </div>

            {/* 实例状态分布 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
                <h3 className="text-base font-medium text-gray-900 dark:text-white mb-6">实例状态分布</h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">运行中</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.running} ({((stats.running / stats.total) * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-green-600 h-2.5 rounded-full"
                        style={{ width: `${stats.total > 0 ? (stats.running / stats.total) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">已停止</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.stopped} ({((stats.stopped / stats.total) * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-gray-500 h-2.5 rounded-full"
                        style={{ width: `${stats.total > 0 ? (stats.stopped / stats.total) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">异常</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.error} ({((stats.error / stats.total) * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-red-500 h-2.5 rounded-full"
                        style={{ width: `${stats.total > 0 ? (stats.error / stats.total) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 border border-gray-100 dark:border-gray-700">
                <h3 className="text-base font-medium text-gray-900 dark:text-white mb-6">实例类型分布</h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">单机实例</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.single} ({((stats.single / stats.total) * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-blue-600 h-2.5 rounded-full"
                        style={{ width: `${stats.total > 0 ? (stats.single / stats.total) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">主备实例</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.cluster} ({((stats.cluster / stats.total) * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-purple-600 h-2.5 rounded-full"
                        style={{ width: `${stats.total > 0 ? (stats.cluster / stats.total) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-gray-600 dark:text-gray-300">总存储使用</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{stats.totalStorage}GB</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                      <div
                        className="bg-yellow-500 h-2.5 rounded-full"
                        style={{ width: `${stats.totalStorage > 0 ? Math.min((stats.totalStorage / 5000) * 100, 100) : 0}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 列表页面 */}
        {activeTab === 'list' && (
          <>
            {/* 搜索栏 */}
            <div className="p-4">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fa-solid fa-search text-gray-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="搜索实例名称..."
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {/* 实例列表 */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">实例名称</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">部署模式</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">版本</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">存储</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建时间</th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {sortedInstances.length > 0 ? (
                    sortedInstances.map((instance) => (
                      <tr key={instance.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150 ${(instance as any).isSlave ? 'bg-gray-50/50 dark:bg-gray-700/30' : ''}`}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                          <div className="flex items-center">
                            {(instance as any).isSlave && (
                              <span className="text-gray-400 mr-2">└─</span>
                            )}
                            {instance.type === '主备' && !instance.masterId && (
                              <span className="inline-flex items-center justify-center w-5 h-5 mr-2 text-xs font-bold text-blue-600 bg-blue-100 rounded" title="主库">M</span>
                            )}
                            {(instance as any).isSlave && (
                              <span className="inline-flex items-center justify-center w-5 h-5 mr-2 text-xs font-bold text-green-600 bg-green-100 rounded" title="从库">S</span>
                            )}
                            <span>{instance.name}</span>
                            {/* 显示备库创建状态 */}
                            {(instance as any).slaveCreating && (
                              <span className="ml-2 inline-flex items-center px-2 py-0.5 text-xs font-medium text-orange-600 bg-orange-100 rounded-full animate-pulse" title="备库正在创建中">
                                <i className="fa-solid fa-spinner fa-spin mr-1"></i>
                                备库创建中
                              </span>
                            )}
                            {/* 显示备库数量 */}
                            {instance.type === '主备' && !instance.masterId && (instance as any).slaveCount > 0 && !(instance as any).slaveCreating && (
                              <span className="ml-2 text-xs text-gray-400" title={`${(instance as any).slaveCount} 个备库`}>
                                ({(instance as any).slaveCount}备)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{instance.type}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{instance.version}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{instance.storage}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusClass(instance.status)}`}>
                            {getStatusText(instance.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{instance.created}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex justify-end space-x-2">
                            <button
                              onClick={() => {
                                setTimeout(() => setSelectedInstance(instance), 0); // 再设置，确保触发更新
                                setIsConnectModalOpen(true);
                              }}
                              className="text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 p-1"
                              title="连接信息"
                            >
                              <i className="fa-solid fa-plug"></i>
                            </button>
                            <Link to={`/instances/${instance.id}`}
                              className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 p-1"
                              title="查看详情"
                            >
                              <i className="fa-solid fa-eye"></i>
                            </Link>
                            <button
                              onClick={() => handleInstanceAction(instance.id, instance.status === 'running' ? 'stop' : 'start')}
                              className={`p-1 ${instance.status === 'running'
                                ? 'text-orange-600 dark:text-orange-400 hover:text-orange-800 dark:hover:text-orange-300'
                                : 'text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300'
                                }`}
                              title={instance.status === 'running' ? '停止' : '启动'}
                              disabled={instance.status === 'creating' || instance.status === 'error'}
                            >
                              <i className={instance.status === 'running' ? 'fa-solid fa-power-off' : 'fa-solid fa-play'}></i>
                            </button>
                            <button
                              onClick={() => handleInstanceAction(instance.id, 'restart')}
                              className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 p-1"
                              title="重启"
                              disabled={instance.status !== 'running'}
                            >
                              <i className="fa-solid fa-sync-alt"></i>
                            </button>
                            {/* 升级按钮 - 仅单机实例显示 */}
                            {instance.status === 'running' && (instance.type === '单机' || instance.type === 'standalone') && (
                              <button
                                onClick={() => {
                                  setUpgradeInstance(instance);
                                  setIsUpgradeDialogOpen(true);
                                }}
                                className="text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 p-1"
                                title="升级为主从"
                              >
                                <i className="fa-solid fa-arrow-up"></i>
                              </button>
                            )}
                            <button
                              onClick={() => handleInstanceAction(instance.id, 'delete')}
                              className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 p-1"
                              title="删除"
                            >
                              <i className="fa-solid fa-trash-alt"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center">
                        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg py-8">
                          <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full inline-flex mb-4">
                            <i className="fa-solid fa-box-open text-gray-400 text-2xl"></i>
                          </div>
                          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">暂无实例</h3>
                          <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto mb-6">您的团队还没有创建任何数据库实例，点击下方按钮开始创建您的第一个实例。</p>
                          <button
                            onClick={() => setIsCreateModalOpen(true)}
                            className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                          >
                            <i className="fa-solid fa-plus mr-2"></i>
                            创建新实例
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 创建实例模态框 */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">创建新实例</h3>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  实例名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  className={`block w-full px-3 py-2 border ${formErrors.name ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                  placeholder="例如: erp-dev"
                />
                {formErrors.name && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.name}</p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  只能包含小写字母、数字和连字符，不能以连字符开头或结尾
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    部署模式
                  </label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="单机">单机</option>
                    <option value="主备">主备</option>
                  </select>
                  {formData.type === '主备' && (
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                      <i className="fa-solid fa-info-circle mr-1"></i>
                      将同时创建主库和备库，备库配置与主库相同
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    MySQL 版本
                  </label>
                  <select
                    name="version"
                    value={formData.version}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="5.7">5.7</option>
                    <option value="8.0">8.0</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  存储大小 (GB) <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center">
                  <input
                    type="number"
                    name="storage"
                    value={formData.storage}
                    onChange={handleInputChange}
                    min="10"
                    max="500"
                    className={`block w-full px-3 py-2 border ${formErrors.storage ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                  />
                  <span className="ml-3 text-sm text-gray-500 dark:text-gray-400">GB</span>
                </div>
                {formErrors.storage && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.storage}</p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  最小10GB，最大500GB
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    CPU (核)
                  </label>
                  <select
                    name="cpu"
                    value={formData.cpu}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="1">1 核</option>
                    <option value="2">2 核</option>
                    <option value="4">4 核</option>
                    <option value="8">8 核</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    内存 (GB)
                  </label>
                  <select
                    name="memory"
                    value={formData.memory}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="1">1 GB</option>
                    <option value="2">2 GB</option>
                    <option value="4">4 GB</option>
                    <option value="8">8 GB</option>
                    <option value="16">16 GB</option>
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Root 密码 (可选，不填则自动生成)
                  </label>
                  <input
                    type="password"
                    name="rootPassword"
                    value={formData.rootPassword}
                    onChange={handleInputChange}
                    placeholder="请输入 root 用户密码"
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      字符集
                    </label>
                    <select
                      name="charset"
                      value={formData.charset}
                      onChange={handleInputChange}
                      className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      <option value="utf8mb4">utf8mb4</option>
                      <option value="utf8">utf8</option>
                      <option value="latin1">latin1</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      排序规则
                    </label>
                    <select
                      name="collation"
                      value={formData.collation}
                      onChange={handleInputChange}
                      className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {formData.charset === 'utf8mb4' && (
                        <>
                          <option value="utf8mb4_general_ci">utf8mb4_general_ci</option>
                          <option value="utf8mb4_unicode_ci">utf8mb4_unicode_ci</option>
                          <option value="utf8mb4_0900_ai_ci">utf8mb4_0900_ai_ci</option>
                        </>
                      )}
                      {formData.charset === 'utf8' && (
                        <>
                          <option value="utf8_general_ci">utf8_general_ci</option>
                          <option value="utf8_unicode_ci">utf8_unicode_ci</option>
                        </>
                      )}
                      {formData.charset === 'latin1' && (
                        <option value="latin1_swedish_ci">latin1_swedish_ci</option>
                      )}
                    </select>
                  </div>
                </div>
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleCreateInstance}
                className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                创建实例
              </button>
            </div>
          </div>

          {/* 数据库连接模态框 */}
          {isConnectModalOpen && selectedInstance && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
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
                      连接到实例: <span className="font-medium text-gray-900 dark:text-white">{selectedInstance.name}</span>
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
                    onClick={() => {
                      // 模拟连接数据库操作
                      if (dbCredentials.username && dbCredentials.password) {
                        toast.success(`成功连接到实例 ${selectedInstance.name}`);
                        setIsConnectModalOpen(false);
                        // 在实际应用中，这里应该跳转到SQL工作台
                      } else {
                        toast.error("请输入用户名和密码");
                      }
                    }}
                    className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                  >
                    连接
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 升级对话框 */}
      {upgradeInstance && (
        <UpgradeDialog
          isOpen={isUpgradeDialogOpen}
          onClose={() => {
            setIsUpgradeDialogOpen(false);
            setUpgradeInstance(null);
          }}
          instanceId={upgradeInstance.id}
          instanceName={upgradeInstance.name}
          masterCpu={upgradeInstance.configuration?.cpu || 2}
          masterMemory={(upgradeInstance.configuration?.memory || 2) * 1024}
          masterStorage={upgradeInstance.storage ? parseInt(upgradeInstance.storage) * 1024 * 1024 * 1024 : 10737418240}
          onSuccess={() => {
            toast.success('升级任务已创建');
            fetchInstances();
          }}
        />
      )}

      {/* 删除进度对话框 */}
      {deleteProgress.isDeleting && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mr-3">
                <i className="fa-solid fa-trash text-red-600 dark:text-red-400"></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  正在删除{deleteProgress.isMasterSlave ? '主备实例' : '实例'}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">{deleteProgress.instanceName}</p>
              </div>
            </div>

            {/* 进度条 */}
            <div className="mb-4">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-300">{deleteProgress.currentStep}</span>
                <span className="text-gray-500 dark:text-gray-400">{deleteProgress.progress}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                <div 
                  className="bg-red-600 h-2.5 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${deleteProgress.progress}%` }}
                ></div>
              </div>
            </div>

            {/* 步骤列表 */}
            <div className="space-y-2">
              {deleteProgress.steps.map((step, index) => {
                const currentIndex = deleteProgress.steps.indexOf(deleteProgress.currentStep);
                const isCompleted = index < currentIndex;
                const isCurrent = index === currentIndex;
                const isPending = index > currentIndex;

                return (
                  <div key={step} className="flex items-center text-sm">
                    {isCompleted && (
                      <i className="fa-solid fa-check-circle text-green-500 mr-2 w-4"></i>
                    )}
                    {isCurrent && (
                      <i className="fa-solid fa-spinner fa-spin text-red-500 mr-2 w-4"></i>
                    )}
                    {isPending && (
                      <i className="fa-regular fa-circle text-gray-300 dark:text-gray-600 mr-2 w-4"></i>
                    )}
                    <span className={`${
                      isCompleted ? 'text-green-600 dark:text-green-400' :
                      isCurrent ? 'text-red-600 dark:text-red-400 font-medium' :
                      'text-gray-400 dark:text-gray-500'
                    }`}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>

            {deleteProgress.isMasterSlave && (
              <p className="mt-4 text-xs text-gray-500 dark:text-gray-400 text-center">
                正在删除主库和所有关联的备库...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
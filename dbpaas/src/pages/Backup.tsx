import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { getBackups, createBackup, deleteBackup, restoreBackup, Backup as IBackup, getBackupPolicies, createBackupPolicy, updateBackupPolicy, deleteBackupPolicy } from '@/api/backupService';
import { getInstances, Instance } from '@/api/instanceService';

export default function Backup() {
  const [backupsData, setBackupsData] = useState<IBackup[]>([]);
  const [instancesList, setInstancesList] = useState<Instance[]>([]);

  // 备份策略状态
  const [policiesData, setPoliciesData] = useState<any[]>([]);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    instanceId: '',
    name: '',
    schedule: '0 2 * * *',
    type: 'full',
    retentionDays: 7,
    enabled: true
  });

  // 获取备份和实例列表，以及所有策略
  const fetchData = async () => {
    try {
      // 1. 获取所有实例
      const instancesRes = await getInstances() as any;
      const instances = instancesRes.items || [];
      setInstancesList(instances);

      // 2. 获取所有备份 (API支持全局获取)
      const backupsRes = await getBackups() as any;
      setBackupsData(backupsRes.items || []);

      // 3. 获取所有实例的策略 (并行请求)
      if (instances.length > 0) {
        const policiesPromises = instances.map((inst: any) =>
          getBackupPolicies(inst.id).then(policies =>
            policies.map(p => ({ ...p, instanceName: inst.name, instanceId: inst.id }))
          ).catch(() => [])
        );
        const allPolicies = (await Promise.all(policiesPromises)).flat();
        setPoliciesData(allPolicies);
      }
    } catch (error) {
      console.error('Failed to fetch backup data:', error);
      // toast.error('加载备份数据失败'); // Prevent spamming toasts during polling
    }
  };

  useEffect(() => {
    fetchData();
    // Poll every 5 seconds to update status
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('backups');

  const [isCreateBackupModalOpen, setIsCreateBackupModalOpen] = useState(false);
  const [backupConfig, setBackupConfig] = useState({
    instanceId: '',
    type: 'full',
    name: '',
    description: '',
    retention: 7,
    schedule: 'manual'
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // 获取所有实例列表（已改为从 API 获取并存储在 instancesList 中）

  // 处理表单变更
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setBackupConfig(prev => ({ ...prev, [name]: value }));

    // 清除对应字段的错误
    if (formErrors[name]) {
      setFormErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  // 验证表单
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!backupConfig.instanceId) {
      errors.instanceId = '请选择数据库实例';
    }

    if (!backupConfig.name.trim()) {
      errors.name = '备份名称不能为空';
    } else if (backupConfig.name.trim().length < 3 || backupConfig.name.trim().length > 50) {
      errors.name = '备份名称长度必须在3-50个字符之间';
    }

    if (backupConfig.retention <= 0) {
      errors.retention = '保留时间必须大于0';
    }

    if (backupConfig.schedule === 'scheduled' && !backupConfig.name.includes('{date}')) {
      errors.name = '定时备份名称必须包含 {date} 占位符';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 处理创建备份
  const handleCreateBackup = async () => {
    if (isCreateBackupModalOpen) {
      if (validateForm()) {
        try {
          await createBackup({
            instanceId: backupConfig.instanceId,
            name: backupConfig.name,
            type: backupConfig.type as any, // 'full'
            retention: backupConfig.retention
          });
          toast.success(`成功创建备份: ${backupConfig.name}`);
          setIsCreateBackupModalOpen(false);
          fetchData(); // 刷新列表

          // 重置表单
          setBackupConfig({
            instanceId: '',
            type: 'full',
            name: '',
            description: '',
            retention: 7,
            schedule: 'manual'
          });
        } catch (error: any) {
          console.error(error);
          toast.error(`创建备份失败: ${error.message || '未知错误'}`);
        }
      }
    } else {
      setIsCreateBackupModalOpen(true);
    }
  };

  // 处理恢复操作
  const handleRestore = async (backupId: string) => {
    const backup = backupsData.find(b => b.id === backupId);
    if (!backup) return;

    if (!window.confirm(`确定要将实例恢复到备份 "${backup.name}" 的状态吗？此操作不可逆！`)) return;

    try {
      toast.info(`正在提交恢复请求...`);
      // API restoreBackup(id, data: { instanceId })
      await restoreBackup(backupId, { instanceId: backup.instanceId });
      toast.success(`备份恢复任务已提交`);
    } catch (error: any) {
      console.error(error);
      toast.error(`恢复失败: ${error.message || '未知错误'}`);
    }
  };

  // 处理删除备份
  const handleDeleteBackup = async (backupId: string) => {
    const backup = backupsData.find(b => b.id === backupId);
    if (!backup) return;

    if (window.confirm('确定要删除此备份吗？此操作不可恢复。')) {
      try {
        await deleteBackup(backupId); // deleteBackup only takes ID
        setBackupsData(prev => prev.filter(b => b.id !== backupId));
        toast.success(`备份已删除`);
      } catch (error: any) {
        console.error(error);
        toast.error(`删除备份失败: ${error.message || '未知错误'}`);
      }
    }
  };

  // 处理策略启用/禁用
  const handleTogglePolicy = async (policy: any) => {
    try {
      await updateBackupPolicy(policy.instanceId, policy.id, { enabled: !policy.enabled });
      toast.success(`策略已${!policy.enabled ? '启用' : '禁用'}`);
      fetchData(); // 重新加载数据
    } catch (error: any) {
      console.error(error);
      toast.error(`更新策略失败: ${error.message || '未知错误'}`);
    }
  };

  // 处理删除策略
  const handleDeletePolicy = async (policy: any) => {
    if (!window.confirm('确定要删除此备份策略吗？')) return;
    try {
      await deleteBackupPolicy(policy.instanceId, policy.id);
      toast.success('备份策略已删除');
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error(`删除策略失败: ${error.message || '未知错误'}`);
    }
  };

  // 处理创建备份策略
  const handleCreatePolicy = async () => {
    if (!policyForm.instanceId) {
      toast.error('请选择数据库实例');
      return;
    }
    if (!policyForm.name) {
      toast.error('请输入策略名称');
      return;
    }

    try {
      await createBackupPolicy(policyForm.instanceId, policyForm);
      toast.success('备份策略已创建');
      setIsPolicyModalOpen(false);
      setPolicyForm({
        instanceId: '',
        name: '',
        schedule: '0 2 * * *',
        type: 'full',
        retentionDays: 7,
        enabled: true
      });
      fetchData();
    } catch (error: any) {
      console.error(error);
      toast.error(`创建策略失败: ${error.message || '未知错误'}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">备份恢复</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">管理数据库备份和恢复操作</p>
        </div>

        <div className="flex space-x-3">
          {activeTab === 'backups' ? (
            <button
              onClick={handleCreateBackup}
              className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
            >
              <i className="fa-solid fa-plus mr-2"></i>
              创建备份
            </button>
          ) : (
            <button
              onClick={handleCreatePolicy}
              className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
            >
              <i className="fa-solid fa-plus mr-2"></i>
              创建备份策略
            </button>
          )}
        </div>
      </div>

      {/* 标签页 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex">
            <button
              onClick={() => setActiveTab('backups')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'backups'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              备份列表
            </button>
            <button
              onClick={() => setActiveTab('policies')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'policies'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              备份策略
            </button>
          </div>
        </div>

        {/* 备份列表 */}
        {activeTab === 'backups' && (
          <>
            {/* 搜索栏 */}
            <div className="p-4">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fa-solid fa-search text-gray-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="搜索备份名称或实例..."
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {/* 备份表格 */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">备份名称</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">实例</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">类型</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">大小</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建时间</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">保留时间</th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {backupsData.map((backup) => (
                    <tr key={backup.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{backup.name}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{backup.instance}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{backup.type}</td>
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
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{backup.retention}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-2">
                          <button
                            onClick={() => handleRestore(backup.id)}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 p-1"
                            title="恢复"
                            disabled={backup.status !== 'success'}
                          >
                            <i className="fa-solid fa-undo"></i>
                          </button>
                          <button
                            onClick={() => handleDeleteBackup(backup.id)}
                            className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 p-1"
                            title="删除"
                          >
                            <i className="fa-solid fa-trash-alt"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 备份策略 */}
        {activeTab === 'policies' && (
          <>
            {/* 操作按钮 */}
            <div className="p-4 flex justify-end">
              <button
                onClick={() => setIsPolicyModalOpen(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
              >
                <i className="fa-solid fa-plus mr-2"></i>
                创建备份策略
              </button>
            </div>

            {/* 策略表格 */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">策略名称</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">应用实例</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">执行计划</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">保留时间</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {policiesData.map((policy) => (
                    <tr key={policy.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{policy.name}</td>
                      <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{policy.instanceName}</td>
                      <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{policy.schedule}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{policy.retention}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${policy.enabled ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' :
                          'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                          }`}>
                          {policy.enabled ? '启用' : '禁用'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-2">
                          <button
                            onClick={() => handleTogglePolicy(policy)}
                            className={`p-1 ${policy.enabled
                              ? 'text-orange-600 dark:text-orange-400 hover:text-orange-800 dark:hover:text-orange-300'
                              : 'text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300'
                              }`}
                            title={policy.enabled ? '禁用' : '启用'}
                          >
                            <i className={policy.enabled ? 'fa-solid fa-power-off' : 'fa-solid fa-play'}></i>
                          </button>
                          <button
                            onClick={() => handleDeletePolicy(policy)}
                            className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 p-1"
                            title="删除"
                          >
                            <i className="fa-solid fa-trash-alt"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 创建备份模态框 */}
      {isCreateBackupModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">创建备份</h3>
              <button
                onClick={() => setIsCreateBackupModalOpen(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  数据库实例 <span className="text-red-500">*</span>
                </label>
                <select
                  name="instanceId"
                  value={backupConfig.instanceId}
                  onChange={handleInputChange}
                  className={`block w-full px-3 py-2 border ${formErrors.instanceId ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                >
                  <option value="">请选择实例</option>
                  {instancesList.map(inst => (
                    <option key={inst.id} value={inst.id}>{inst.name}</option>
                  ))}
                </select>
                {formErrors.instanceId && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.instanceId}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    备份类型
                  </label>
                  <select
                    name="type"
                    value={backupConfig.type}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="full">全量备份</option>
                    <option value="incremental">增量备份</option>
                    <option value="logical">逻辑备份</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    备份方式
                  </label>
                  <select
                    name="schedule"
                    value={backupConfig.schedule}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="manual">立即执行</option>
                    <option value="scheduled">定时执行</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  备份名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={backupConfig.name}
                  onChange={handleInputChange}
                  placeholder="例如: erp-dev-backup-{date}"
                  className={`block w-full px-3 py-2 border ${formErrors.name ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                />
                {formErrors.name && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.name}</p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  定时备份请包含 <code className="bg-gray-100 dark:bg-gray-700 px-1 py-0.5 rounded text-red-600 dark:text-red-400">{'{date}'}</code> 占位符
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  描述
                </label>
                <textarea
                  name="description"
                  value={backupConfig.description}
                  onChange={handleInputChange}
                  rows={2}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                ></textarea>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  保留时间 (天)
                </label>
                <input
                  type="number"
                  name="retention"
                  value={backupConfig.retention}
                  onChange={handleInputChange}
                  min="1"
                  className={`block w-full px-3 py-2 border ${formErrors.retention ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                />
                {formErrors.retention && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.retention}</p>
                )}
              </div>

              {backupConfig.schedule === 'scheduled' && (
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
                  <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">定时备份配置</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        执行周期
                      </label>
                      <select
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      >
                        <option value="daily">每天</option>
                        <option value="weekly">每周</option>
                        <option value="monthly">每月</option>
                        <option value="custom">自定义</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        执行时间
                      </label>
                      <input
                        type="time"
                        defaultValue="02:00"
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => setIsCreateBackupModalOpen(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleCreateBackup}
                className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                创建备份
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 创建备份策略模态框 */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">创建备份策略</h3>
              <button
                onClick={() => setIsPolicyModalOpen(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  数据库实例 <span className="text-red-500">*</span>
                </label>
                <select
                  value={policyForm.instanceId}
                  onChange={(e) => setPolicyForm({ ...policyForm, instanceId: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">请选择实例</option>
                  {instancesList.map(inst => (
                    <option key={inst.id} value={inst.id}>{inst.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  策略名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={policyForm.name}
                  onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })}
                  placeholder="例如: 每日自动备份"
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Cron 表达式
                </label>
                <input
                  type="text"
                  value={policyForm.schedule}
                  onChange={(e) => setPolicyForm({ ...policyForm, schedule: e.target.value })}
                  placeholder="0 2 * * *"
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono"
                />
                <p className="text-xs text-gray-500 mt-1">默认为每天凌晨2点: 0 2 * * *</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  保留天数
                </label>
                <input
                  type="number"
                  value={policyForm.retentionDays}
                  onChange={(e) => setPolicyForm({ ...policyForm, retentionDays: parseInt(e.target.value) || 7 })}
                  min="1"
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex items-center">
                <input
                  id="policy-enabled"
                  type="checkbox"
                  checked={policyForm.enabled}
                  onChange={(e) => setPolicyForm({ ...policyForm, enabled: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="policy-enabled" className="ml-2 block text-sm text-gray-900 dark:text-white">
                  立即启用
                </label>
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => setIsPolicyModalOpen(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleCreatePolicy}
                className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                保存策略
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
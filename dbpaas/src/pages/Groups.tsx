import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { getGroups, createGroup, updateGroup, deleteGroup, getGroupsResourcesDistribution, Group, GroupResourceDistributionItem } from '@/api/groupService';

// 图表颜色
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

export default function Groups() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [storageDistribution, setStorageDistribution] = useState<GroupResourceDistributionItem[]>([]);
  const [instanceDistribution, setInstanceDistribution] = useState<GroupResourceDistributionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('list');
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [newGroup, setNewGroup] = useState({
    name: '',
    description: '',
    maxInstances: 10,
    maxStorage: 500 // GB
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // 获取组列表和统计数据
  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [groupsRes, distributionRes] = await Promise.all([
        getGroups(),
        getGroupsResourcesDistribution()
      ]);
      setGroups(groupsRes.items || []);
      setStorageDistribution(distributionRes.storageDistribution || []);
      setInstanceDistribution(distributionRes.instanceDistribution || []);
    } catch (error) {
      console.error('Failed to fetch groups data:', error);
      toast.error('加载组数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // 处理创建组表单变更
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setNewGroup(prev => ({ ...prev, [name]: value }));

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

    if (!newGroup.name.trim()) {
      errors.name = '组名称不能为空';
    } else if (newGroup.name.trim().length < 2 || newGroup.name.trim().length > 20) {
      errors.name = '组名称长度必须在2-20个字符之间';
    }

    if (!newGroup.description.trim()) {
      errors.description = '描述不能为空';
    }

    if (newGroup.maxInstances <= 0) {
      errors.maxInstances = '最大实例数必须大于0';
    }

    if (newGroup.maxStorage <= 0) {
      errors.maxStorage = '最大存储容量必须大于0';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 处理创建/更新组
  const handleSaveGroup = async () => {
    if (validateForm()) {
      try {
        const payload = {
          name: newGroup.name,
          description: newGroup.description,
          maxInstances: Number(newGroup.maxInstances),
          maxStorage: Number(newGroup.maxStorage) * 1024 * 1024 * 1024 // GB -> Bytes
        };

        if (isEditMode && editingGroupId) {
          await updateGroup(editingGroupId, payload);
          toast.success(`成功更新组: ${newGroup.name}`);
        } else {
          await createGroup(payload);
          toast.success(`成功创建组: ${newGroup.name}`);
        }

        setNewGroup({
          name: '',
          description: '',
          maxInstances: 10,
          maxStorage: 500
        });
        setIsCreateGroupModalOpen(false);
        setIsEditMode(false);
        setEditingGroupId(null);
        fetchData();
      } catch (error) {
        toast.error(isEditMode ? '更新组失败' : '创建组失败');
      }
    }
  };

  // 处理编辑组
  const handleEditGroup = (group: Group) => {
    setNewGroup({
      name: group.name,
      description: group.description,
      maxInstances: 10, // 后端未直接返回配额，这里保持默认或需要确认扩展接口
      maxStorage: 500
    });
    setEditingGroupId(group.id);
    setIsEditMode(true);
    setIsCreateGroupModalOpen(true);
  };

  // 处理删除组
  const handleDeleteGroup = async (groupId: string) => {
    if (window.confirm('确定要删除此组吗？组内必须没有实例和用户。')) {
      try {
        await deleteGroup(groupId);
        toast.success('组已成功删除');
        fetchData();
      } catch (error: any) {
        toast.error(error.response?.data?.message || '删除组失败');
      }
    }
  };

  // 处理组详情
  const handleGroupDetails = (group: Group) => {
    toast.info(`组 "${group.name}" 的详细统计信息即将上线`);
  };

  const filteredGroups = groups.filter(group =>
    group.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // 为图表转换数据
  const storageChartData = storageDistribution.map(item => ({
    name: item.groupName,
    storage: parseFloat(item.storageUsed) || 0
  }));

  const instanceChartData = instanceDistribution.map(item => ({
    name: item.groupName,
    instances: Number(item.storageUsed) || 0 // 接口复用了字段或需要确认
  }));

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">组管理</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">管理系统中的用户组和资源分配</p>
        </div>

        <button
          onClick={() => setIsCreateGroupModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
        >
          <i className="fa-solid fa-plus mr-2"></i>
          创建新组
        </button>
      </div>

      {/* 标签页 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex">
            <button
              onClick={() => setActiveTab('list')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'list'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              组列表
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'analytics'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              组资源分析
            </button>
          </div>
        </div>

        {/* 组列表 */}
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
                  placeholder="搜索组名称..."
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {/* 组表格 */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">组名称</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">描述</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">实例数</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">成员数</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">存储使用</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">创建时间</th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">正在加载数据...</td>
                    </tr>
                  ) : filteredGroups.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">未找到相关组</td>
                    </tr>
                  ) : filteredGroups.map((group) => (
                    <tr key={group.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{group.name}</td>
                      <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{group.description}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.instances}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.members}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.storage}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${group.status === 'active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' :
                          'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                          }`}>
                          {group.status === 'active' ? '活跃' : '非活跃'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.created}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-2">
                          <button
                            onClick={() => handleGroupDetails(group)}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 p-1"
                            title="查看详情"
                          >
                            <i className="fa-solid fa-eye"></i>
                          </button>
                          <button
                            onClick={() => handleEditGroup(group)}
                            className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 p-1"
                            title="编辑"
                          >
                            <i className="fa-solid fa-edit"></i>
                          </button>
                          <button
                            onClick={() => handleDeleteGroup(group.id)}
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

        {/* 组资源分析 */}
        {activeTab === 'analytics' && (
          <div className="p-6 space-y-8">
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-gray-500">正在加载统计数据...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 存储使用分布 */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">存储使用分布</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={storageChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                          dataKey="storage"
                          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          labelLine={false}
                        >
                          {storageChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => [`${value}GB`, '存储使用']}
                          contentStyle={{
                            backgroundColor: 'white',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 实例数量分布 */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">实例数量分布</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={instanceChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} />
                        <YAxis axisLine={false} tickLine={false} />
                        <Tooltip
                          formatter={(value) => [`${value}个`, '实例数量']}
                          contentStyle={{
                            backgroundColor: 'white',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                          }}
                        />
                        <Bar dataKey="instances" radius={[4, 4, 0, 0]}>
                          {instanceChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* 资源使用详情 */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">资源使用详情</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead className="bg-gray-50 dark:bg-gray-700/50">
                    <tr>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">组名称</th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">实例数量</th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">存储使用</th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">成员数量</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    {groups.map((group) => (
                      <tr key={group.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{group.name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.instances}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.storage}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{group.members}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 创建组模态框 */}
      {isCreateGroupModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{isEditMode ? '编辑组' : '创建新组'}</h3>
              <button
                onClick={() => {
                  setIsCreateGroupModalOpen(false);
                  setIsEditMode(false);
                  setEditingGroupId(null);
                }}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  组名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={newGroup.name}
                  onChange={handleInputChange}
                  className={`block w-full px-3 py-2 border ${formErrors.name ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                />
                {formErrors.name && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.name}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  描述 <span className="text-red-500">*</span>
                </label>
                <textarea
                  name="description"
                  value={newGroup.description}
                  onChange={handleInputChange}
                  rows={3}
                  className={`block w-full px-3 py-2 border ${formErrors.description ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                ></textarea>
                {formErrors.description && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.description}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    最大实例数 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    name="maxInstances"
                    value={newGroup.maxInstances}
                    onChange={handleInputChange}
                    min="1"
                    className={`block w-full px-3 py-2 border ${formErrors.maxInstances ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                  />
                  {formErrors.maxInstances && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.maxInstances}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    最大存储容量 (GB) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    name="maxStorage"
                    value={newGroup.maxStorage}
                    onChange={handleInputChange}
                    min="10"
                    className={`block w-full px-3 py-2 border ${formErrors.maxStorage ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                  />
                  {formErrors.maxStorage && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.maxStorage}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => {
                  setIsCreateGroupModalOpen(false);
                  setIsEditMode(false);
                  setEditingGroupId(null);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleSaveGroup}
                className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                {isEditMode ? '保存修改' : '创建组'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
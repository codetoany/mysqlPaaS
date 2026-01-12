import { useState, useContext, useEffect } from 'react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/authContext';

// 移除模拟数据，改用后端 API
import { getUsers, createUser, updateUser, deleteUser, User } from '@/api/userService';
import { getGroups, Group as UserGroup } from '@/api/groupService';

export default function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [allGroups, setAllGroups] = useState<UserGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterGroup, setFilterGroup] = useState('all');
  const { user } = useContext(AuthContext);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    name: '',
    email: '',
    role: 'member',
    group: ''
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // 获取用户列表
  const fetchUsers = async () => {
    try {
      const data = await getUsers({ page: 1, size: 100 }) as any;
      setUsers(data.items || []);
    } catch (error) {
      toast.error('获取用户列表失败');
    }
  };

  // 获取组列表
  const fetchGroups = async () => {
    try {
      const data = await getGroups();
      setAllGroups(data.items || []);
    } catch (error) {
      toast.error('获取组列表失败');
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    await Promise.all([fetchUsers(), fetchGroups()]);
    setIsLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  // 获取所有组选项
  const groupFilterOptions = ['all', ...allGroups.map(g => g.name)];
  const groupOptions = allGroups.map(g => ({ id: g.id, name: g.name }));

  // 处理创建用户表单变更
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setNewUser(prev => ({ ...prev, [name]: value }));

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
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!newUser.username.trim()) {
      errors.username = '用户名不能为空';
    } else if (newUser.username.trim().length < 3 || newUser.username.trim().length > 20) {
      errors.username = '用户名长度必须在3-20个字符之间';
    }

    if (!newUser.name.trim()) {
      errors.name = '姓名不能为空';
    }

    if (!newUser.email.trim()) {
      errors.email = '邮箱不能为空';
    } else if (!emailRegex.test(newUser.email.trim())) {
      errors.email = '请输入有效的邮箱地址';
    }

    if (!newUser.group) {
      errors.group = '请选择用户组';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 处理创建/编辑用户
  const handleSaveUser = async () => {
    if (validateForm()) {
      try {
        if (isEditMode && editingUserId) {
          await updateUser(editingUserId, {
            name: newUser.name,
            email: newUser.email,
            role: newUser.role,
            groupId: newUser.group,
          });
          toast.success(`成功更新用户: ${newUser.username}`);
        } else {
          await createUser({
            username: newUser.username,
            name: newUser.name,
            email: newUser.email,
            password: 'Password123!', // 初始密码
            role: newUser.role,
            groupId: newUser.group
          });
          toast.success(`成功创建用户: ${newUser.username}`);
        }

        setNewUser({
          username: '',
          name: '',
          email: '',
          role: 'member',
          group: ''
        });
        setIsCreateUserModalOpen(false);
        setEditingUserId(null);
        setIsEditMode(false);
        fetchUsers();
      } catch (error) {
        toast.error(isEditMode ? '更新用户失败' : '创建用户失败');
      }
    }
  };

  // 处理编辑用户
  const handleEditUser = (u: User) => {
    setNewUser({
      username: u.username,
      name: u.name,
      email: u.email,
      role: u.role,
      group: u.groupId || ''
    });
    setEditingUserId(u.id);
    setIsEditMode(true);
    setIsCreateUserModalOpen(true);
  };

  // 处理删除用户
  const handleDeleteUser = async (userId: string | number) => {
    if (window.confirm('确定要删除此用户吗？')) {
      try {
        await deleteUser(userId.toString());
        toast.success('用户已删除');
        fetchUsers();
      } catch (error) {
        toast.error('删除用户失败');
      }
    }
  };

  // 处理启用/禁用用户
  const handleToggleStatus = async (userId: string | number, currentStatus: string) => {
    try {
      const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
      await updateUser(userId.toString(), { status: newStatus });
      toast.success(`用户状态已更新为 ${newStatus === 'active' ? '启用' : '禁用'}`);
      fetchUsers();
    } catch (error) {
      toast.error('更新状态失败');
    }
  };

  // 处理重置密码
  const handleResetPassword = async (userId: string | number) => {
    if (window.confirm('确定要重置此用户的密码吗？')) {
      try {
        await updateUser(userId.toString(), { password: 'NewPassword123!' });
        toast.success('密码已重置为: NewPassword123!');
      } catch (error) {
        toast.error('重置密码失败');
      }
    }
  };

  // 过滤用户数据
  const filteredUsers = users.filter(u => {
    const matchesSearch = u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRole = filterRole === 'all' || u.role === filterRole;

    const matchesGroup = filterGroup === 'all' || (u.groupName || u.group || '-') === filterGroup;

    return matchesSearch && matchesRole && matchesGroup;
  });

  if (!user || user.role !== 'system_admin') {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full inline-flex mb-4">
            <i className="fa-solid fa-exclamation-triangle text-gray-400 text-xl"></i>
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">无权限访问</h3>
          <p className="text-gray-500 dark:text-gray-400 max-w-md">您没有权限访问用户管理页面，请联系系统管理员获取权限。</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">用户管理</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">管理系统用户和权限</p>
        </div>

        <button
          onClick={() => setIsCreateUserModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
        >
          <i className="fa-solid fa-plus mr-2"></i>
          创建用户
        </button>
      </div>

      {/* 筛选栏 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 border border-gray-100 dark:border-gray-700">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 搜索框 */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <i className="fa-solid fa-search text-gray-400"></i>
            </div>
            <input
              type="text"
              placeholder="搜索用户名、姓名或邮箱..."
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* 角色筛选 */}
          <select
            className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 dark:border-gray-600 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
          >
            <option value="all">所有角色</option>
            <option value="system_admin">系统管理员</option>
            <option value="group_admin">组管理员</option>
            <option value="member">普通成员</option>
          </select>

          {/* 组筛选 */}
          <select
            className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 dark:border-gray-600 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)}
          >
            {groupFilterOptions.map(groupName => (
              <option key={groupName} value={groupName}>{groupName === 'all' ? '所有组' : groupName}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 用户表格 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-700/50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">用户名</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">姓名</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">邮箱</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">角色</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">组</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">状态</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">最后登录</th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                    正在加载数据...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                    未找到匹配的用户
                  </td>
                </tr>
              ) : filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{u.username}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{u.name}</td>
                  <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{u.email}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${u.role === 'system_admin' ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300' :
                      u.role === 'group_admin' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300' :
                        'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                      {u.role === 'system_admin' ? '系统管理员' :
                        u.role === 'group_admin' ? '组管理员' : '普通成员'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{u.groupName || u.group || '-'}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${u.status === 'active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' :
                      'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                      {u.status === 'active' ? '启用' : '禁用'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{u.lastLogin || '-'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex justify-end space-x-2">
                      <button
                        onClick={() => handleResetPassword(u.id)}
                        className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 p-1"
                        title="重置密码"
                      >
                        <i className="fa-solid fa-key"></i>
                      </button>
                      <button
                        onClick={() => handleEditUser(u)}
                        className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 p-1"
                        title="编辑"
                        disabled={u.role === 'system_admin' && u.username === 'admin'}
                      >
                        <i className="fa-solid fa-edit"></i>
                      </button>
                      <button
                        onClick={() => handleToggleStatus(u.id, u.status || '')}
                        className={`p-1 ${u.status === 'active'
                          ? 'text-orange-600 dark:text-orange-400 hover:text-orange-800 dark:hover:text-orange-300'
                          : 'text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300'
                          }`}
                        title={u.status === 'active' ? '禁用' : '启用'}
                        disabled={u.role === 'system_admin' && u.username === 'admin'}
                      >
                        <i className={u.status === 'active' ? 'fa-solid fa-power-off' : 'fa-solid fa-play'}></i>
                      </button>
                      <button
                        onClick={() => handleDeleteUser(u.id)}
                        className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 p-1"
                        title="删除"
                        disabled={u.role === 'system_admin' && u.username === 'admin'}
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
      </div>

      {/* 创建用户模态框 */}
      {isCreateUserModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md transform transition-all">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{isEditMode ? '编辑用户' : '创建新用户'}</h3>
              <button
                onClick={() => {
                  setIsCreateUserModalOpen(false);
                  setIsEditMode(false);
                  setEditingUserId(null);
                }}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-500"
              >
                <i className="fa-solid fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  用户名 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="username"
                  value={newUser.username}
                  onChange={handleInputChange}
                  disabled={isEditMode}
                  className={`block w-full px-3 py-2 border ${formErrors.username ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white ${isEditMode ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
                {formErrors.username && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.username}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  姓名 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={newUser.name}
                  onChange={handleInputChange}
                  className={`block w-full px-3 py-2 border ${formErrors.name ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                />
                {formErrors.name && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.name}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  邮箱 <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={newUser.email}
                  onChange={handleInputChange}
                  className={`block w-full px-3 py-2 border ${formErrors.email ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                />
                {formErrors.email && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.email}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    角色
                  </label>
                  <select
                    name="role"
                    value={newUser.role}
                    onChange={handleInputChange}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="member">普通成员</option>
                    <option value="group_admin">组管理员</option>
                    <option value="system_admin">系统管理员</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    用户组 <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="group"
                    value={newUser.group}
                    onChange={handleInputChange}
                    className={`block w-full px-3 py-2 border ${formErrors.group ? 'border-red-300' : 'border-gray-300 dark:border-gray-600'} rounded-lg shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white`}
                  >
                    <option value="">请选择组</option>
                    {groupOptions.map(group => (
                      <option key={group.id} value={group.id}>{group.name}</option>
                    ))}
                  </select>
                  {formErrors.group && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{formErrors.group}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => {
                  setIsCreateUserModalOpen(false);
                  setIsEditMode(false);
                  setEditingUserId(null);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleSaveUser}
                className="px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                {isEditMode ? '保存修改' : '创建用户'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
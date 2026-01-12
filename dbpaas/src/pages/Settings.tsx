import { useState, useContext, useEffect } from 'react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/authContext';
import { useTheme } from '@/hooks/useTheme';
import { getSystemConfig, updateSystemConfig } from '@/api/systemService';

// 默认系统配置数据
const defaultSystemSettings = {
  siteName: 'MySQL DBaaS平台',
  description: '数据库即服务平台，提供便捷的MySQL数据库管理',
  logoUrl: '',
  allowRegistration: true,
  defaultRole: 'member',
  sessionTimeout: 30, // 分钟
  maxInstancesPerUser: 10,
  maxStoragePerUser: 500, // GB
  enableAuditLog: true,
  auditLogRetention: 90, // 天
  emailNotifications: true,
  smsNotifications: false
};

// 模拟安全策略数据
const securitySettings = {
  passwordPolicy: {
    minLength: 8,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSpecialChar: true,
    passwordExpiry: 90, // 天
    historyCount: 5
  },
  twoFactorAuth: {
    enabled: false,
    enforced: false,
    allowedMethods: ['app', 'email']
  },
  ipRestrictions: {
    enabled: false,
    allowedIps: []
  },
  sessionManagement: {
    concurrentSessions: true,
    maxConcurrent: 5,
    idleTimeout: 15 // 分钟
  }
};

// 模拟邮件配置数据
const emailSettings = {
  smtpServer: 'smtp.example.com',
  smtpPort: 587,
  smtpUsername: 'noreply@example.com',
  smtpPassword: '******',
  smtpEncryption: 'tls',
  fromAddress: 'noreply@example.com',
  fromName: 'DBaaS平台',
  sendTestEmailTo: 'admin@example.com'
};

export default function Settings() {
  const [activeTab, setActiveTab] = useState('system');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [systemConfig, setSystemConfig] = useState(defaultSystemSettings);
  const [securityConfig, setSecurityConfig] = useState(securitySettings);
  const [emailConfig, setEmailConfig] = useState(emailSettings);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { user } = useContext(AuthContext);
  const { theme, toggleTheme } = useTheme();

  // 检查用户权限
  const isSystemAdmin = user?.role === 'system_admin';

  // 加载系统配置
  useEffect(() => {
    if (isSystemAdmin) {
      setIsLoading(true);
      getSystemConfig()
        .then((data: any) => {
          // 合并后端返回的配置与默认配置
          setSystemConfig(prev => ({ ...prev, ...data }));
        })
        .catch((err) => {
          console.error('加载系统配置失败:', err);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [isSystemAdmin]);

  // 处理保存系统设置
  const handleSaveSystemSettings = async () => {
    setIsSaving(true);
    try {
      await updateSystemConfig(systemConfig as any);
      toast.success('系统设置已保存');
    } catch (err) {
      toast.error('保存系统设置失败');
      console.error('保存系统设置失败:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // 处理保存安全设置
  const handleSaveSecuritySettings = () => {
    toast.success('安全设置已保存');
  };

  // 处理保存邮件设置
  const handleSaveEmailSettings = () => {
    toast.success('邮件设置已保存');
  };

  // 处理发送测试邮件
  const handleSendTestEmail = () => {
    toast.info('正在发送测试邮件...');
    setTimeout(() => {
      toast.success('测试邮件已发送');
    }, 1500);
  };

  // 处理修改密码
  const handleChangePassword = () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error('请填写所有密码字段');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('新密码和确认密码不匹配');
      return;
    }

    if (newPassword.length < securityConfig.passwordPolicy.minLength) {
      toast.error(`密码长度不能少于 ${securityConfig.passwordPolicy.minLength} 个字符`);
      return;
    }

    toast.success('密码修改成功，请重新登录');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  // 处理系统配置变更
  const handleSystemConfigChange = (key: string, value: any) => {
    setSystemConfig(prev => ({ ...prev, [key]: value }));
  };

  // 处理安全配置变更
  const handleSecurityConfigChange = (section: string, key: string, value: any) => {
    setSecurityConfig(prev => ({
      ...prev,
      [section]: {
        ...prev[section as keyof typeof prev],
        [key]: value
      }
    }));
  };

  // 处理密码策略变更
  const handlePasswordPolicyChange = (key: string, value: any) => {
    setSecurityConfig(prev => ({
      ...prev,
      passwordPolicy: {
        ...prev.passwordPolicy,
        [key]: value
      }
    }));
  };

  // 处理邮件配置变更
  const handleEmailConfigChange = (key: string, value: any) => {
    setEmailConfig(prev => ({ ...prev, [key]: value }));
  };


  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">系统设置</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">配置系统参数和个人偏好</p>
      </div>

      {/* 标签页 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex flex-wrap">
            <button
              onClick={() => setActiveTab('system')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'system'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              disabled={!isSystemAdmin}
            >
              系统配置
            </button>
            <button
              onClick={() => setActiveTab('security')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'security'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              disabled={!isSystemAdmin}
            >
              安全策略
            </button>
            <button
              onClick={() => setActiveTab('email')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'email'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              disabled={!isSystemAdmin}
            >
              邮件配置
            </button>
            <button
              onClick={() => setActiveTab('personal')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'personal'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              个人设置
            </button>
          </div>
        </div>

        {/* 系统配置 */}
        {activeTab === 'system' && (
          <div className="p-6">
            {isSystemAdmin ? (
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">基本设置</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        平台名称
                      </label>
                      <input
                        type="text"
                        value={systemConfig.siteName}
                        onChange={(e) => handleSystemConfigChange('siteName', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        平台描述
                      </label>
                      <input
                        type="text"
                        value={systemConfig.description}
                        onChange={(e) => handleSystemConfigChange('description', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        允许用户注册
                      </label>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          checked={systemConfig.allowRegistration}
                          onChange={(e) => handleSystemConfigChange('allowRegistration', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          允许新用户注册账号
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        默认用户角色
                      </label>
                      <select
                        value={systemConfig.defaultRole}
                        onChange={(e) => handleSystemConfigChange('defaultRole', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      >
                        <option value="member">普通成员</option>
                        <option value="group_admin">组管理员</option>
                        <option value="system_admin">系统管理员</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">资源限制</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        用户最大实例数
                      </label>
                      <input
                        type="number"
                        value={systemConfig.maxInstancesPerUser}
                        onChange={(e) => handleSystemConfigChange('maxInstancesPerUser', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="1"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        用户最大存储容量 (GB)
                      </label>
                      <input
                        type="number"
                        value={systemConfig.maxStoragePerUser}
                        onChange={(e) => handleSystemConfigChange('maxStoragePerUser', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="10"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        会话超时时间 (分钟)
                      </label>
                      <input
                        type="number"
                        value={systemConfig.sessionTimeout}
                        onChange={(e) => handleSystemConfigChange('sessionTimeout', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="5"
                        max="120"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">日志与通知</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        启用审计日志
                      </label>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          checked={systemConfig.enableAuditLog}
                          onChange={(e) => handleSystemConfigChange('enableAuditLog', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          记录用户操作审计日志
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        审计日志保留时间 (天)
                      </label>
                      <input
                        type="number"
                        value={systemConfig.auditLogRetention}
                        onChange={(e) => handleSystemConfigChange('auditLogRetention', parseInt(e.target.value))} className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="7"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        启用邮件通知
                      </label>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          checked={systemConfig.emailNotifications}
                          onChange={(e) => handleSystemConfigChange('emailNotifications', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          通过邮件发送系统通知
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        启用短信通知
                      </label>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          checked={systemConfig.smsNotifications}
                          onChange={(e) => handleSystemConfigChange('smsNotifications', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          通过短信发送系统通知
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleSaveSystemSettings}
                    disabled={isSaving}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSaving ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                        保存中...
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-save mr-2"></i>
                        保存设置
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-64">
                <div className="text-center">
                  <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full inline-flex mb-4">
                    <i className="fa-solid fa-exclamation-triangle text-gray-400 text-xl"></i>
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">无权限访问</h3>
                  <p className="text-gray-500 dark:text-gray-400 max-w-md">您没有权限访问系统配置，请联系系统管理员获取权限。</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 安全策略 */}
        {activeTab === 'security' && (
          <div className="p-6">
            {isSystemAdmin ? (
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">密码策略</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        最小密码长度
                      </label>
                      <input
                        type="number"
                        value={securityConfig.passwordPolicy.minLength}
                        onChange={(e) => handlePasswordPolicyChange('minLength', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="6"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        密码过期时间 (天)
                      </label>
                      <input
                        type="number"
                        value={securityConfig.passwordPolicy.passwordExpiry}
                        onChange={(e) => handlePasswordPolicyChange('passwordExpiry', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="0"
                        placeholder="0表示永不过期"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="requireUppercase"
                            checked={securityConfig.passwordPolicy.requireUppercase}
                            onChange={(e) => handlePasswordPolicyChange('requireUppercase', e.target.checked)}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label htmlFor="requireUppercase" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            要求包含大写字母
                          </label>
                        </div>
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="requireLowercase"
                            checked={securityConfig.passwordPolicy.requireLowercase}
                            onChange={(e) => handlePasswordPolicyChange('requireLowercase', e.target.checked)}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label htmlFor="requireLowercase" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            要求包含小写字母
                          </label>
                        </div>
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="requireNumber"
                            checked={securityConfig.passwordPolicy.requireNumber}
                            onChange={(e) => handlePasswordPolicyChange('requireNumber', e.target.checked)}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label htmlFor="requireNumber" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            要求包含数字
                          </label>
                        </div>
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="requireSpecialChar"
                            checked={securityConfig.passwordPolicy.requireSpecialChar}
                            onChange={(e) => handlePasswordPolicyChange('requireSpecialChar', e.target.checked)}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label htmlFor="requireSpecialChar" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            要求包含特殊字符
                          </label>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        禁止使用最近N次密码
                      </label>
                      <input
                        type="number"
                        value={securityConfig.passwordPolicy.historyCount}
                        onChange={(e) => handlePasswordPolicyChange('historyCount', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                        min="0"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">双因素认证</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div className="md:col-span-2">
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          id="enable2FA"
                          checked={securityConfig.twoFactorAuth.enabled}
                          onChange={(e) => handleSecurityConfigChange('twoFactorAuth', 'enabled', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <label htmlFor="enable2FA" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          启用双因素认证
                        </label>
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          id="enforce2FA"
                          checked={securityConfig.twoFactorAuth.enforced}
                          onChange={(e) => handleSecurityConfigChange('twoFactorAuth', 'enforced', e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          disabled={!securityConfig.twoFactorAuth.enabled}
                        />
                        <label htmlFor="enforce2FA" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                          强制所有用户启用双因素认证
                        </label>
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        允许的双因素认证方式
                      </label>
                      <div className="space-y-2">
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="2faApp"
                            checked={securityConfig.twoFactorAuth.allowedMethods.includes('app')}
                            onChange={(e) => {
                              const methods = [...securityConfig.twoFactorAuth.allowedMethods];
                              if (e.target.checked) {
                                if (!methods.includes('app')) methods.push('app');
                              } else {
                                const index = methods.indexOf('app');
                                if (index > -1) methods.splice(index, 1);
                              }
                              handleSecurityConfigChange('twoFactorAuth', 'allowedMethods', methods);
                            }}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            disabled={!securityConfig.twoFactorAuth.enabled}
                          />
                          <label htmlFor="2faApp" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            认证应用 (如Google Authenticator)
                          </label>
                        </div>
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="2faEmail"
                            checked={securityConfig.twoFactorAuth.allowedMethods.includes('email')}
                            onChange={(e) => {
                              const methods = [...securityConfig.twoFactorAuth.allowedMethods];
                              if (e.target.checked) {
                                if (!methods.includes('email')) methods.push('email');
                              } else {
                                const index = methods.indexOf('email');
                                if (index > -1) methods.splice(index, 1);
                              }
                              handleSecurityConfigChange('twoFactorAuth', 'allowedMethods', methods);
                            }}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            disabled={!securityConfig.twoFactorAuth.enabled}
                          />
                          <label htmlFor="2faEmail" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                            邮件验证码
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleSaveSecuritySettings}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
                  >
                    <i className="fa-solid fa-save mr-2"></i>
                    保存设置
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-64">
                <div className="text-center">
                  <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full inline-flex mb-4">
                    <i className="fa-solid fa-exclamation-triangle text-gray-400 text-xl"></i>
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">无权限访问</h3>
                  <p className="text-gray-500 dark:text-gray-400 max-w-md">您没有权限访问安全策略设置，请联系系统管理员获取权限。</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 邮件配置 */}
        {activeTab === 'email' && (
          <div className="p-6">
            {isSystemAdmin ? (
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">SMTP服务器设置</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        SMTP服务器
                      </label>
                      <input
                        type="text"
                        value={emailConfig.smtpServer}
                        onChange={(e) => handleEmailConfigChange('smtpServer', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        SMTP端口
                      </label>
                      <input
                        type="number"
                        value={emailConfig.smtpPort}
                        onChange={(e) => handleEmailConfigChange('smtpPort', parseInt(e.target.value))}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        SMTP用户名
                      </label>
                      <input
                        type="text"
                        value={emailConfig.smtpUsername}
                        onChange={(e) => handleEmailConfigChange('smtpUsername', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        SMTP密码
                      </label>
                      <input
                        type="password"
                        value={emailConfig.smtpPassword}
                        onChange={(e) => handleEmailConfigChange('smtpPassword', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        加密方式
                      </label>
                      <select
                        value={emailConfig.smtpEncryption}
                        onChange={(e) => handleEmailConfigChange('smtpEncryption', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      >
                        <option value="none">无</option>
                        <option value="tls">TLS</option>
                        <option value="ssl">SSL</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">发件人设置</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        发件人邮箱
                      </label>
                      <input
                        type="email"
                        value={emailConfig.fromAddress}
                        onChange={(e) => handleEmailConfigChange('fromAddress', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        发件人名称
                      </label>
                      <input
                        type="text"
                        value={emailConfig.fromName}
                        onChange={(e) => handleEmailConfigChange('fromName', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">测试邮件</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        发送测试邮件到
                      </label>
                      <input
                        type="email"
                        value={emailConfig.sendTestEmailTo}
                        onChange={(e) => handleEmailConfigChange('sendTestEmailTo', e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        onClick={handleSendTestEmail}
                        className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-all duration-200"
                      >
                        <i className="fa-solid fa-paper-plane mr-2"></i>
                        发送测试邮件
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleSaveSecuritySettings}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
                  >
                    <i className="fa-solid fa-save mr-2"></i>
                    保存设置
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-64">
                <div className="text-center">
                  <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full inline-flex mb-4">
                    <i className="fa-solid fa-exclamation-triangle text-gray-400 text-xl"></i>
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">无权限访问</h3>
                  <p className="text-gray-500 dark:text-gray-400 max-w-md">您没有权限访问邮件配置，请联系系统管理员获取权限。</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 个人设置 */}
        {activeTab === 'personal' && (
          <div className="p-6 space-y-8">
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">外观设置</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      主题模式
                    </label>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      选择您喜欢的界面主题
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() => theme === 'light' || toggleTheme()}
                      className={`px-4 py-2 rounded-lg ${theme === 'light'
                        ? 'bg-white border border-gray-300 shadow-sm text-gray-900'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-300 dark:hover:bg-gray-600'
                        }`}
                    >
                      <i className="fa-solid fa-sun mr-2"></i>浅色
                    </button>
                    <button
                      onClick={() => theme === 'dark' || toggleTheme()}
                      className={`px-4 py-2 rounded-lg ${theme === 'dark'
                        ? 'bg-gray-800 border border-gray-700 shadow-sm text-white'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-300 dark:hover:bg-gray-600'
                        }`}
                    >
                      <i className="fa-solid fa-moon mr-2"></i>深色
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">密码修改</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    当前密码
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    新密码
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    密码长度至少8位，包含大小写字母、数字和特殊字符
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    确认新密码
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleChangePassword}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
                  >
                    <i className="fa-solid fa-key mr-2"></i>
                    修改密码
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
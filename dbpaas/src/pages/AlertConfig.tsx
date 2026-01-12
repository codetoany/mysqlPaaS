import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  getEmailConfig,
  updateEmailConfig,
  testEmailConfig,
  getAlertSilences,
  createAlertSilence,
  deleteAlertSilence,
  endAlertSilence,
  getAlertStats,
  EmailConfig,
  AlertSilence,
  AlertStats,
} from '@/api/alertService';
import { getAlertRules, AlertRule } from '@/api/alertService';
import { getInstances, Instance } from '@/api/instanceService';

export default function AlertConfig() {
  const [activeTab, setActiveTab] = useState('email');
  const [stats, setStats] = useState<AlertStats | null>(null);

  // 邮件配置
  const [emailConfig, setEmailConfig] = useState<EmailConfig | null>(null);
  const [emailForm, setEmailForm] = useState({
    smtpHost: '',
    smtpPort: 587,
    username: '',
    password: '',
    fromEmail: '',
    fromName: '',
    enabled: true,
  });
  const [testEmail, setTestEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);

  // 静默规则
  const [silences, setSilences] = useState<AlertSilence[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [isSilenceModalOpen, setIsSilenceModalOpen] = useState(false);
  const [silenceForm, setSilenceForm] = useState({
    ruleId: '',
    instanceId: '',
    reason: '',
    duration: 60,
  });

  const fetchData = async () => {
    try {
      const [emailRes, silencesRes, rulesRes, instancesRes, statsRes] = await Promise.all([
        getEmailConfig(),
        getAlertSilences({ size: 100 }),
        getAlertRules({ size: 100 }),
        getInstances() as any,
        getAlertStats(),
      ]);

      setEmailConfig(emailRes);
      if (emailRes.id) {
        setEmailForm({
          smtpHost: emailRes.smtpHost || '',
          smtpPort: emailRes.smtpPort || 587,
          username: emailRes.username || '',
          password: '',
          fromEmail: emailRes.fromEmail || '',
          fromName: emailRes.fromName || '',
          enabled: emailRes.enabled ?? true,
        });
      }

      setSilences(silencesRes.items || []);
      setRules(rulesRes.items || []);
      setInstances(instancesRes.items || []);
      setStats(statsRes);
    } catch (error) {
      console.error('加载配置失败:', error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSaveEmailConfig = async () => {
    if (!emailForm.smtpHost || !emailForm.username || !emailForm.fromEmail) {
      toast.error('请填写必填字段');
      return;
    }

    setEmailLoading(true);
    try {
      await updateEmailConfig(emailForm);
      toast.success('邮件配置已保存');
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '保存失败');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleTestEmail = async () => {
    if (!testEmail) {
      toast.error('请输入测试邮箱');
      return;
    }

    setEmailLoading(true);
    try {
      await testEmailConfig({ toEmail: testEmail });
      toast.success('测试邮件已发送');
    } catch (error: any) {
      toast.error(error.message || '发送失败');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleCreateSilence = async () => {
    if (!silenceForm.reason) {
      toast.error('请输入静默原因');
      return;
    }

    try {
      await createAlertSilence(silenceForm);
      toast.success('静默规则已创建');
      setIsSilenceModalOpen(false);
      setSilenceForm({ ruleId: '', instanceId: '', reason: '', duration: 60 });
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '创建失败');
    }
  };

  const handleDeleteSilence = async (id: string) => {
    if (!window.confirm('确定要删除此静默规则吗？')) return;
    try {
      await deleteAlertSilence(id);
      toast.success('静默规则已删除');
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '删除失败');
    }
  };

  const handleEndSilence = async (id: string) => {
    try {
      await endAlertSilence(id);
      toast.success('静默已结束');
      fetchData();
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    }
  };

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">告警配置</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">配置邮件通知和静默规则</p>
      </div>

      {/* 统计卡片 */}
      {stats && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">活跃告警</div>
            <div className="text-2xl font-bold text-red-600">{stats.totalActive}</div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">今日告警</div>
            <div className="text-2xl font-bold text-orange-600">{stats.todayCount}</div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">本周告警</div>
            <div className="text-2xl font-bold text-blue-600">{stats.weekCount}</div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">活跃静默</div>
            <div className="text-2xl font-bold text-gray-600">{silences.filter(s => s.active).length}</div>
          </div>
        </div>
      )}

      {/* 标签页 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex">
            <button
              onClick={() => setActiveTab('email')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'email'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
              }`}
            >
              邮件配置
            </button>
            <button
              onClick={() => setActiveTab('silence')}
              className={`px-6 py-4 text-sm font-medium ${activeTab === 'silence'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
              }`}
            >
              静默规则
            </button>
          </div>
        </div>


        {/* 邮件配置 */}
        {activeTab === 'email' && (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  SMTP 服务器 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={emailForm.smtpHost}
                  onChange={(e) => setEmailForm({ ...emailForm, smtpHost: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="smtp.example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  SMTP 端口 <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={emailForm.smtpPort}
                  onChange={(e) => setEmailForm({ ...emailForm, smtpPort: parseInt(e.target.value) || 587 })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  用户名 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={emailForm.username}
                  onChange={(e) => setEmailForm({ ...emailForm, username: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  密码 {!emailConfig?.id && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="password"
                  value={emailForm.password}
                  onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder={emailConfig?.id ? '留空保持原密码' : ''}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  发件人邮箱 <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={emailForm.fromEmail}
                  onChange={(e) => setEmailForm({ ...emailForm, fromEmail: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="noreply@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">发件人名称</label>
                <input
                  type="text"
                  value={emailForm.fromName}
                  onChange={(e) => setEmailForm({ ...emailForm, fromName: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="MySQL PaaS"
                />
              </div>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="emailEnabled"
                checked={emailForm.enabled}
                onChange={(e) => setEmailForm({ ...emailForm, enabled: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded"
              />
              <label htmlFor="emailEnabled" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                启用邮件通知
              </label>
            </div>

            <div className="flex justify-between items-end pt-4 border-t border-gray-200 dark:border-gray-700">
              <div className="flex items-end space-x-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">测试邮箱</label>
                  <input
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    className="block w-64 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="test@example.com"
                  />
                </div>
                <button
                  onClick={handleTestEmail}
                  disabled={emailLoading}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 disabled:opacity-50"
                >
                  发送测试
                </button>
              </div>
              <button
                onClick={handleSaveEmailConfig}
                disabled={emailLoading}
                className="px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
              >
                保存配置
              </button>
            </div>
          </div>
        )}

        {/* 静默规则 */}
        {activeTab === 'silence' && (
          <div className="p-6">
            <div className="flex justify-end mb-4">
              <button
                onClick={() => setIsSilenceModalOpen(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
              >
                <i className="fa-solid fa-plus mr-2"></i>
                创建静默
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">适用范围</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">原因</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">时间范围</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">创建人</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">状态</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {silences.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-gray-500">暂无静默规则</td>
                    </tr>
                  ) : (
                    silences.map((silence) => (
                      <tr key={silence.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <td className="px-6 py-4 text-sm">
                          <div className="text-gray-900 dark:text-white">
                            {silence.ruleName || '所有规则'}
                          </div>
                          <div className="text-gray-500 dark:text-gray-400">
                            {silence.instanceName || '所有实例'}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{silence.reason}</td>
                        <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                          <div>{silence.startTime}</div>
                          <div>至 {silence.endTime}</div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{silence.createdBy}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            silence.active
                              ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300'
                              : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                          }`}>
                            {silence.active ? '生效中' : '已结束'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end space-x-2">
                            {silence.active && (
                              <button
                                onClick={() => handleEndSilence(silence.id)}
                                className="text-orange-600 hover:text-orange-800 p-1"
                                title="结束静默"
                              >
                                <i className="fa-solid fa-stop"></i>
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteSilence(silence.id)}
                              className="text-red-600 hover:text-red-800 p-1"
                              title="删除"
                            >
                              <i className="fa-solid fa-trash-alt"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 创建静默模态框 */}
      {isSilenceModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">创建静默规则</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  适用规则 <span className="text-gray-400 text-xs">(不选则适用所有规则)</span>
                </label>
                <select
                  value={silenceForm.ruleId}
                  onChange={(e) => setSilenceForm({ ...silenceForm, ruleId: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">所有规则</option>
                  {rules.map(rule => (
                    <option key={rule.id} value={rule.id}>{rule.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  适用实例 <span className="text-gray-400 text-xs">(不选则适用所有实例)</span>
                </label>
                <select
                  value={silenceForm.instanceId}
                  onChange={(e) => setSilenceForm({ ...silenceForm, instanceId: e.target.value })}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">所有实例</option>
                  {instances.map(inst => (
                    <option key={inst.id} value={inst.id}>{inst.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  静默原因 <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={silenceForm.reason}
                  onChange={(e) => setSilenceForm({ ...silenceForm, reason: e.target.value })}
                  rows={2}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="例如: 计划维护窗口"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">持续时间 (分钟)</label>
                <input
                  type="number"
                  value={silenceForm.duration}
                  onChange={(e) => setSilenceForm({ ...silenceForm, duration: parseInt(e.target.value) || 60 })}
                  min={1}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-xl">
              <button
                onClick={() => setIsSilenceModalOpen(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50"
              >
                取消
              </button>
              <button
                onClick={handleCreateSilence}
                className="px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

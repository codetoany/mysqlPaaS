import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
    getBackupPolicies,
    createBackupPolicy,
    deleteBackupPolicy,
    updateBackupPolicy,
    BackupPolicy
} from '@/api/backupService';

interface BackupPolicyModalProps {
    isOpen: boolean;
    onClose: () => void;
    instanceId: string;
}

export default function BackupPolicyModal({ isOpen, onClose, instanceId }: BackupPolicyModalProps) {
    const [policies, setPolicies] = useState<BackupPolicy[]>([]);
    const [loading, setLoading] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newPolicy, setNewPolicy] = useState({
        name: '每日备份',
        schedule: '0 2 * * *', // 默认每天凌晨2点
        type: 'full',
        retentionDays: 7,
        enabled: true
    });

    useEffect(() => {
        if (isOpen && instanceId) {
            loadPolicies();
        }
    }, [isOpen, instanceId]);

    const loadPolicies = async () => {
        setLoading(true);
        try {
            const data = await getBackupPolicies(instanceId);
            setPolicies(data);
        } catch (error) {
            console.error(error);
            toast.error('加载备份策略失败');
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await createBackupPolicy(instanceId, newPolicy);
            toast.success('备份策略已创建');
            setIsCreating(false);
            loadPolicies();
            // 重置表单
            setNewPolicy({
                name: '每日备份',
                schedule: '0 2 * * *',
                type: 'full',
                retentionDays: 7,
                enabled: true
            });
        } catch (error: any) {
            console.error(error);
            toast.error(`创建备份策略失败: ${error.message || '未知错误'}`);
        }
    };

    const handleDelete = async (policyId: string) => {
        if (!window.confirm('确定要删除此备份策略吗？')) return;
        try {
            await deleteBackupPolicy(instanceId, policyId);
            toast.success('备份策略已删除');
            loadPolicies();
        } catch (error) {
            console.error(error);
            toast.error('删除备份策略失败');
        }
    };

    const handleToggleEnabled = async (policy: BackupPolicy) => {
        try {
            await updateBackupPolicy(instanceId, policy.id, { enabled: !policy.enabled });
            toast.success(`策略已${!policy.enabled ? '启用' : '禁用'}`);
            loadPolicies();
        } catch (error: any) {
            console.error(error);
            toast.error(`更新策略状态失败: ${error.message || '未知错误'}`);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-2xl transform transition-all flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
                <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white">备份策略管理</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-500">
                        <i className="fa-solid fa-times"></i>
                    </button>
                </div>

                <div className="p-6 overflow-y-auto flex-1">
                    {/* 创建策略表单 */}
                    {isCreating ? (
                        <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-4 mb-6 border border-gray-200 dark:border-gray-700">
                            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-4">新建策略</h4>
                            <form onSubmit={handleCreate} className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">策略名称</label>
                                        <input
                                            type="text"
                                            required
                                            value={newPolicy.name}
                                            onChange={e => setNewPolicy({ ...newPolicy, name: e.target.value })}
                                            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">执行时间 (Cron表达式)</label>
                                        <input
                                            type="text"
                                            required
                                            value={newPolicy.schedule}
                                            onChange={e => setNewPolicy({ ...newPolicy, schedule: e.target.value })}
                                            placeholder="例如: 0 2 * * *"
                                            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm"
                                        />
                                        <p className="text-xs text-gray-500 mt-1">分 时 日 月 周</p>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">备份类型</label>
                                        <select
                                            value={newPolicy.type}
                                            onChange={e => setNewPolicy({ ...newPolicy, type: e.target.value })}
                                            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm"
                                        >
                                            <option value="full">全量备份</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">保留天数</label>
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            value={newPolicy.retentionDays}
                                            onChange={e => setNewPolicy({ ...newPolicy, retentionDays: parseInt(e.target.value) })}
                                            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm"
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end space-x-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsCreating(false)}
                                        className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-3 py-1.5 border border-transparent rounded-md text-sm text-white bg-blue-600 hover:bg-blue-700"
                                    >
                                        保存
                                    </button>
                                </div>
                            </form>
                        </div>
                    ) : (
                        <div className="mb-6 flex justify-end">
                            <button
                                onClick={() => setIsCreating(true)}
                                className="inline-flex items-center px-3 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
                            >
                                <i className="fa-solid fa-plus mr-2"></i>
                                添加策略
                            </button>
                        </div>
                    )}

                    {/* 策略列表 */}
                    {loading ? (
                        <div className="flex justify-center p-8">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        </div>
                    ) : policies.length === 0 ? (
                        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                            暂无备份策略
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {policies.map(policy => (
                                <div key={policy.id} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 flex justify-between items-center shadow-sm">
                                    <div>
                                        <div className="flex items-center space-x-2">
                                            <h4 className="text-sm font-medium text-gray-900 dark:text-white">{policy.name}</h4>
                                            <span className={`inline-flex px-2 py-0.5 text-xs rounded-full ${policy.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                                {policy.enabled ? '已启用' : '已禁用'}
                                            </span>
                                        </div>
                                        <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 flex items-center space-x-4">
                                            <span><i className="fa-regular fa-clock mr-1"></i> {policy.schedule}</span>
                                            <span><i className="fa-solid fa-history mr-1"></i> 保留 {policy.retention}</span>
                                            <span><i className="fa-solid fa-database mr-1"></i> {policy.type === 'full' ? '全量' : '增量'}</span>
                                        </div>
                                    </div>
                                    <div className="flex space-x-2">
                                        <button
                                            onClick={() => handleToggleEnabled(policy)}
                                            className={`p-1.5 rounded-md ${policy.enabled ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:bg-gray-50'}`}
                                            title={policy.enabled ? '禁用' : '启用'}
                                        >
                                            <i className={`fa-solid ${policy.enabled ? 'fa-toggle-on' : 'fa-toggle-off'} text-lg`}></i>
                                        </button>
                                        <button
                                            onClick={() => handleDelete(policy.id)}
                                            className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                            title="删除"
                                        >
                                            <i className="fa-solid fa-trash-alt"></i>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

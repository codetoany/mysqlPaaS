import { toast } from 'sonner';
import { instanceAction, deleteInstance, Instance } from '@/api/instanceService';

/**
 * 管理实例操作的 Hook
 * 包含启动、停止、重启、删除等操作
 */
export function useInstanceActions(fetchInstances: () => void) {
    // 处理实例操作
    const handleInstanceAction = async (
        instanceId: string,
        action: 'start' | 'stop' | 'restart' | 'delete',
        instance: Instance | undefined
    ) => {
        if (!instance) return;

        if (action === 'delete') {
            if (window.confirm(`确定要删除实例 ${instance.name} 吗？此操作不可恢复。`)) {
                try {
                    // 调用专门的删除API
                    await deleteInstance(instanceId);
                    toast.success(`实例 ${instance.name} 删除请求已发送`);
                    fetchInstances();
                } catch (error) {
                    toast.error('删除实例失败');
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

    return {
        handleInstanceAction
    };
}

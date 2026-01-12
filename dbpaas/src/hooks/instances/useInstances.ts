import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { getInstances, Instance } from '@/api/instanceService';

/**
 * 管理实例列表的 Hook
 * 负责获取实例列表数据并管理加载状态
 */
export function useInstances() {
    const [instances, setInstances] = useState<Instance[]>([]);
    const [isLoading, setIsLoading] = useState(true);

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
        } catch (error) {
            console.error('Failed to load instances:', error);
            toast.error('加载实例数据失败');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchInstances();
    }, []);

    return {
        instances,
        isLoading,
        fetchInstances,
        setInstances
    };
}

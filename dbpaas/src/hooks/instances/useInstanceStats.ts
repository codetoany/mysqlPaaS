import { useMemo } from 'react';
import { Instance } from '@/api/instanceService';

/**
 * 计算实例统计数据的 Hook
 */
export function useInstanceStats(instances: Instance[]) {
    const stats = useMemo(() => {
        return {
            total: instances.length,
            running: instances.filter(inst => inst.status === 'running').length,
            stopped: instances.filter(inst => inst.status === 'stopped').length,
            error: instances.filter(inst => inst.status === 'error').length,
            single: instances.filter(inst => inst.type === '单机').length,
            cluster: instances.filter(inst => inst.type === '主备').length,
            totalStorage: instances.reduce((sum, inst) => {
                // Handle "50GB" or "50" or number 50
                const storageStr = String(inst.storage || '0').replace('GB', '');
                const storageNum = parseInt(storageStr);
                return sum + (isNaN(storageNum) ? 0 : storageNum);
            }, 0)
        };
    }, [instances]);

    return stats;
}

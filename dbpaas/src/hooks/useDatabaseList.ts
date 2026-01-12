import { useState, useCallback } from 'react';
import { executeSQL, SQLExecutionResult } from '@/api/sqlService';
import { toast } from 'sonner';

interface UseDatabaseListReturn {
    databases: string[];
    selectedDb: string;
    setSelectedDb: (db: string) => void;
    fetchDatabases: (instanceId: string) => Promise<void>;
    loading: boolean;
}

/**
 * 数据库列表管理 Hook
 * 负责获取、管理和切换数据库
 */
export const useDatabaseList = (initialDb: string = 'mysql'): UseDatabaseListReturn => {
    const [databases, setDatabases] = useState<string[]>([initialDb]);
    const [selectedDb, setSelectedDb] = useState(initialDb);
    const [loading, setLoading] = useState(false);

    // 获取数据库列表
    const fetchDatabases = useCallback(async (instanceId: string) => {
        if (!instanceId) {
            console.log('No instance ID provided for fetching databases');
            return;
        }

        setLoading(true);
        try {
            console.log('Fetching databases for instance:', instanceId);

            // 执行 SHOW DATABASES 查询
            const result: SQLExecutionResult = await executeSQL({
                instanceId,
                sql: 'SHOW DATABASES;',
                database: 'mysql' // 连接到默认的 mysql 库来查询
            });

            console.log('SHOW DATABASES result:', result);

            if (result.success && result.data && result.data.length > 0) {
                // 打印第一行数据用于调试
                console.log('First row sample:', result.data[0]);

                // 健壮的解析逻辑：获取每一行的第一个值，无论列名是什么
                const dbs = result.data
                    .map((row: any) => {
                        // 如果是对象，取第一个属性的值
                        if (typeof row === 'object' && row !== null) {
                            const values = Object.values(row);
                            if (values.length > 0) {
                                return String(values[0]);
                            }
                        }
                        // 如果是字符串，直接返回
                        if (typeof row === 'string') {
                            return row;
                        }
                        return null;
                    })
                    .filter(db => db) as string[];

                console.log('Parsed databases:', dbs);

                if (dbs.length > 0) {
                    setDatabases(dbs);
                    toast.success(`已加载 ${dbs.length} 个数据库`);

                    // 如果当前选中的不在列表中，重置为第一个
                    setSelectedDb(prev => {
                        if (!dbs.includes(prev)) {
                            return dbs[0];
                        }
                        return prev;
                    });
                } else {
                    console.warn('Parsed databases array is empty');
                    toast.warning('未能解析到任何数据库');
                }
            } else {
                console.error('Invalid result:', result);
                toast.error(`获取数据库列表失败: ${result.error || '数据格式错误'}`);
            }
        } catch (error) {
            console.error('Failed to fetch databases:', error);
            toast.error(`获取数据库列表异常: ${error instanceof Error ? error.message : '未知错误'}`);
        } finally {
            setLoading(false);
        }
    }, []);

    // 切换数据库并显示提示
    const handleSetSelectedDb = useCallback((db: string) => {
        setSelectedDb(db);
        toast.success(`当前会话已切换至: ${db}`);
    }, []);

    return {
        databases,
        selectedDb,
        setSelectedDb: handleSetSelectedDb,
        fetchDatabases,
        loading,
    };
};

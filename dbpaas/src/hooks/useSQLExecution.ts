import { useState, useCallback } from 'react';
import { executeSQL, SQLExecutionResult } from '@/api/sqlService';
import { toast } from 'sonner';

interface UseSQLExecutionReturn {
    result: SQLExecutionResult | null;
    isExecuting: boolean;
    executeQuery: (instanceId: string, sql: string, database: string) => Promise<SQLExecutionResult | null>;
    clearResult: () => void;
}

/**
 * SQL 执行 Hook
 * 负责执行 SQL 查询并管理执行状态和结果
 */
export const useSQLExecution = (): UseSQLExecutionReturn => {
    const [result, setResult] = useState<SQLExecutionResult | null>(null);
    const [isExecuting, setIsExecuting] = useState(false);

    // 执行SQL查询
    const executeQuery = useCallback(
        async (
            instanceId: string,
            sql: string,
            database: string
        ): Promise<SQLExecutionResult | null> => {
            if (!sql.trim()) {
                toast.warning('请输入SQL语句');
                return null;
            }

            if (!instanceId) {
                toast.error('未找到实例信息，请重新连接');
                return null;
            }

            setIsExecuting(true);
            setResult(null);

            try {
                const queryResult = await executeSQL({
                    instanceId,
                    sql,
                    database,
                });

                setResult(queryResult);

                if (queryResult.success) {
                    toast.success('执行成功');
                } else {
                    toast.error('执行出错');
                }

                return queryResult;
            } catch (error) {
                console.error('SQL执行失败:', error);
                toast.error('执行失败，请检查网络或后端服务');

                const errorResult: SQLExecutionResult = {
                    success: false,
                    error: error instanceof Error ? error.message : '未知错误',
                };

                setResult(errorResult);
                return errorResult;
            } finally {
                setIsExecuting(false);
            }
        },
        []
    );

    // 清除查询结果
    const clearResult = useCallback(() => {
        setResult(null);
    }, []);

    return {
        result,
        isExecuting,
        executeQuery,
        clearResult,
    };
};

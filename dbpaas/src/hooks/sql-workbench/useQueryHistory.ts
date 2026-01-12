import { useState, useEffect } from 'react';

export interface QueryHistoryItem {
    id: string;
    sql: string;
    database: string;
    timestamp: number;
    success: boolean;
    executionTime?: number;
    error?: string;
}

const MAX_HISTORY_ITEMS = 50;
const STORAGE_KEY = 'sql_workbench_query_history';

/**
 * 管理 SQL 查询历史记录的 Hook
 * 使用 localStorage 持久化历史记录
 */
export function useQueryHistory() {
    const [history, setHistory] = useState<QueryHistoryItem[]>([]);

    // 从 localStorage 加载历史记录
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                setHistory(parsed);
            }
        } catch (error) {
            console.error('Failed to load query history:', error);
        }
    }, []);

    // 保存历史记录到 localStorage
    const saveToStorage = (items: QueryHistoryItem[]) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
        } catch (error) {
            console.error('Failed to save query history:', error);
        }
    };

    // 添加新的查询记录
    const addHistory = (item: Omit<QueryHistoryItem, 'id' | 'timestamp'>) => {
        const newItem: QueryHistoryItem = {
            ...item,
            id: Date.now().toString() + Math.random().toString(36),
            timestamp: Date.now(),
        };

        setHistory(prev => {
            // 添加到开头，限制最大数量
            const updated = [newItem, ...prev].slice(0, MAX_HISTORY_ITEMS);
            saveToStorage(updated);
            return updated;
        });
    };

    // 删除单条历史记录
    const removeHistory = (id: string) => {
        setHistory(prev => {
            const updated = prev.filter(item => item.id !== id);
            saveToStorage(updated);
            return updated;
        });
    };

    // 清空所有历史记录
    const clearHistory = () => {
        setHistory([]);
        localStorage.removeItem(STORAGE_KEY);
    };

    return {
        history,
        addHistory,
        removeHistory,
        clearHistory,
    };
}

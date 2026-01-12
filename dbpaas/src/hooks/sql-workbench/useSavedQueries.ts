import { useState, useEffect } from 'react';

export interface SavedQuery {
    id: string;
    name: string;
    sql: string;
    description?: string;
    category?: string;
    createdAt: number;
    updatedAt: number;
}

const STORAGE_KEY = 'sql_workbench_saved_queries';

/**
 * 管理保存的 SQL 查询的 Hook
 * 使用 localStorage 持久化数据
 */
export function useSavedQueries() {
    const [queries, setQueries] = useState<SavedQuery[]>([]);

    // 从 localStorage 加载保存的查询
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                setQueries(parsed);
            }
        } catch (error) {
            console.error('Failed to load saved queries:', error);
        }
    }, []);

    // 保存到 localStorage
    const saveToStorage = (items: SavedQuery[]) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
        } catch (error) {
            console.error('Failed to save queries:', error);
        }
    };

    // 添加新查询
    const addQuery = (query: Omit<SavedQuery, 'id' | 'createdAt' | 'updatedAt'>) => {
        const now = Date.now();
        const newQuery: SavedQuery = {
            ...query,
            id: now.toString() + Math.random().toString(36),
            createdAt: now,
            updatedAt: now,
        };

        setQueries(prev => {
            const updated = [...prev, newQuery];
            saveToStorage(updated);
            return updated;
        });

        return newQuery.id;
    };

    // 更新查询
    const updateQuery = (id: string, updates: Partial<Omit<SavedQuery, 'id' | 'createdAt'>>) => {
        setQueries(prev => {
            const updated = prev.map(q =>
                q.id === id
                    ? { ...q, ...updates, updatedAt: Date.now() }
                    : q
            );
            saveToStorage(updated);
            return updated;
        });
    };

    // 删除查询
    const deleteQuery = (id: string) => {
        setQueries(prev => {
            const updated = prev.filter(q => q.id !== id);
            saveToStorage(updated);
            return updated;
        });
    };

    // 根据 ID 获取查询
    const getQuery = (id: string) => {
        return queries.find(q => q.id === id);
    };

    return {
        queries,
        addQuery,
        updateQuery,
        deleteQuery,
        getQuery,
    };
}

import { useState } from 'react';
import { SavedQuery } from '@/hooks/sql-workbench';

interface SavedQueriesProps {
    queries: SavedQuery[];
    onSelectQuery: (sql: string) => void;
    onSave: (query: Omit<SavedQuery, 'id' | 'createdAt' | 'updatedAt'>) => void;
    onDelete: (id: string) => void;
    currentSQL: string;
}

/**
 * 保存的查询组件
 * 管理和显示保存的 SQL 查询
 */
export default function SavedQueries({
    queries,
    onSelectQuery,
    onSave,
    onDelete,
    currentSQL,
}: SavedQueriesProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [queryName, setQueryName] = useState('');
    const [queryDescription, setQueryDescription] = useState('');

    const handleSave = () => {
        if (!queryName.trim() || !currentSQL.trim()) return;

        onSave({
            name: queryName.trim(),
            sql: currentSQL,
            description: queryDescription.trim() || undefined,
        });

        setQueryName('');
        setQueryDescription('');
        setIsSaveModalOpen(false);
    };

    return (
        <>
            <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                {/* 标题栏 */}
                <div
                    className="px-4 py-2 flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                    onClick={() => setIsOpen(!isOpen)}
                >
                    <div className="flex items-center space-x-2">
                        <i className={`fa-solid fa-chevron-${isOpen ? 'down' : 'right'} text-gray-500 text-xs`} />
                        <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                            保存的查询
                        </h3>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                            ({queries.length})
                        </span>
                    </div>

                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsSaveModalOpen(true);
                        }}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                        title="保存当前查询"
                    >
                        <i className="fa-solid fa-plus mr-1" />
                        保存
                    </button>
                </div>

                {/* 查询列表 */}
                {isOpen && (
                    <div className="max-h-60 overflow-y-auto">
                        {queries.length === 0 ? (
                            <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                                暂无保存的查询
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100 dark:divide-gray-700">
                                {queries.map((query) => (
                                    <div
                                        key={query.id}
                                        className="px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 group"
                                    >
                                        <div className="flex items-start justify-between">
                                            <div
                                                className="flex-1 min-w-0 mr-2 cursor-pointer"
                                                onClick={() => onSelectQuery(query.sql)}
                                            >
                                                <div className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                                    {query.name}
                                                </div>
                                                {query.description && (
                                                    <div className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                                        {query.description}
                                                    </div>
                                                )}
                                                <div className="text-xs font-mono text-gray-600 dark:text-gray-500 truncate mt-1">
                                                    {query.sql}
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => {
                                                    if (window.confirm(`确定要删除查询"${query.name}"吗？`)) {
                                                        onDelete(query.id);
                                                    }
                                                }}
                                                className="opacity-0 group-hover:opacity-100 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 transition-opacity"
                                                title="删除"
                                            >
                                                <i className="fa-solid fa-trash text-xs" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* 保存查询模态框 */}
            {isSaveModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-md">
                        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                                保存查询
                            </h3>
                        </div>

                        <div className="p-4 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    查询名称 <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={queryName}
                                    onChange={(e) => setQueryName(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    placeholder="例如: 查询所有用户"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    描述 (可选)
                                </label>
                                <textarea
                                    value={queryDescription}
                                    onChange={(e) => setQueryDescription(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    placeholder="简要描述这个查询的用途"
                                    rows={2}
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    SQL 语句
                                </label>
                                <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-700 max-h-32 overflow-auto">
                                    <pre className="text-xs font-mono text-gray-900 dark:text-white whitespace-pre-wrap">
                                        {currentSQL}
                                    </pre>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end space-x-3 rounded-b-lg">
                            <button
                                onClick={() => {
                                    setIsSaveModalOpen(false);
                                    setQueryName('');
                                    setQueryDescription('');
                                }}
                                className="px-4 py-2 text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={!queryName.trim() || !currentSQL.trim()}
                                className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                保存
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

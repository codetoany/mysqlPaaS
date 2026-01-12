import { QueryHistoryItem } from '@/hooks/sql-workbench';

interface QueryHistoryProps {
    history: QueryHistoryItem[];
    onSelectQuery: (sql: string) => void;
    onClear: () => void;
    isOpen: boolean;
    onToggle: () => void;
}

/**
 * 查询历史组件
 * 显示 SQL 查询历史记录
 */
export default function QueryHistory({
    history,
    onSelectQuery,
    onClear,
    isOpen,
    onToggle,
}: QueryHistoryProps) {
    // 格式化时间
    const formatTime = (timestamp: number) => {
        const date = new Date(timestamp);
        const now = new Date();
        const isToday = date.toDateString() === now.toDateString();

        if (isToday) {
            return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        }
        return date.toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    return (
        <div className="border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
            {/* 标题栏 */}
            <div
                className="px-4 py-2 flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                onClick={onToggle}
            >
                <div className="flex items-center space-x-2">
                    <i className={`fa-solid fa-chevron-${isOpen ? 'down' : 'up'} text-gray-500 text-xs`} />
                    <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                        查询历史
                    </h3>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                        ({history.length})
                    </span>
                </div>

                {history.length > 0 && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('确定要清空所有历史记录吗？')) {
                                onClear();
                            }
                        }}
                        className="text-xs text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300"
                    >
                        <i className="fa-solid fa-trash mr-1" />
                        清空
                    </button>
                )}
            </div>

            {/* 历史记录列表 */}
            {isOpen && (
                <div className="max-h-40 overflow-y-auto">
                    {history.length === 0 ? (
                        <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                            暂无查询历史
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-100 dark:divide-gray-700">
                            {history.map((item) => (
                                <div
                                    key={item.id}
                                    onClick={() => onSelectQuery(item.sql)}
                                    className="px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer transition-colors duration-150"
                                >
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1 min-w-0 mr-2">
                                            <div className="text-xs font-mono text-gray-900 dark:text-white truncate">
                                                {item.sql}
                                            </div>
                                            <div className="flex items-center space-x-2 mt-1">
                                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                                    [{item.database}]
                                                </span>
                                                <span className="text-xs text-gray-400 dark:text-gray-500">
                                                    {formatTime(item.timestamp)}
                                                </span>
                                                {item.executionTime !== undefined && (
                                                    <span className="text-xs text-gray-400 dark:text-gray-500">
                                                        {item.executionTime.toFixed(3)}s
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div>
                                            {item.success ? (
                                                <i className="fa-solid fa-circle-check text-green-500 text-xs" />
                                            ) : (
                                                <i className="fa-solid fa-circle-xmark text-red-500 text-xs" title={item.error} />
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

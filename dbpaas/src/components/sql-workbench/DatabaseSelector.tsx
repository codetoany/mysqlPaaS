interface DatabaseSelectorProps {
    databases: string[];
    selectedDb: string;
    onChange: (db: string) => void;
    onRefresh: () => void;
    loading?: boolean;
}

/**
 * 数据库选择器组件
 * 提供数据库下拉选择和刷新功能
 */
export default function DatabaseSelector({
    databases,
    selectedDb,
    onChange,
    onRefresh,
    loading = false,
}: DatabaseSelectorProps) {
    return (
        <div className="mt-3 flex items-center space-x-2">
            <label className="text-sm text-gray-600 dark:text-gray-400">
                当前数据库:
            </label>

            <select
                value={selectedDb}
                onChange={(e) => onChange(e.target.value)}
                disabled={loading}
                className="text-sm border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
                {databases.map((db) => (
                    <option key={db} value={db}>
                        {db}
                    </option>
                ))}
            </select>

            <button
                onClick={onRefresh}
                disabled={loading}
                className="text-gray-500 hover:text-blue-500 disabled:opacity-50"
                title="刷新数据库列表"
            >
                <i className={`fa-solid fa-sync text-sm ${loading ? 'animate-spin' : ''}`} />
            </button>
        </div>
    );
}

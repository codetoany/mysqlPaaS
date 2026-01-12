interface SQLEditorProps {
    value: string;
    onChange: (value: string) => void;
    onExecute: () => void;
    executing: boolean;
}

/**
 * SQL 编辑器组件
 * 提供SQL输入框和快捷键支持
 */
export default function SQLEditor({
    value,
    onChange,
    onExecute,
    executing,
}: SQLEditorProps) {
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        // Ctrl/Cmd + Enter 执行SQL
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            onExecute();
        }
    };

    return (
        <div className="relative">
            <textarea
                className="w-full h-40 p-3 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono text-sm"
                placeholder="输入SQL查询语句... (例如: SHOW DATABASES;)"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={executing}
            />
            <div className="absolute bottom-2 right-2 text-xs text-gray-400">
                Ctrl + Enter 执行
            </div>
        </div>
    );
}

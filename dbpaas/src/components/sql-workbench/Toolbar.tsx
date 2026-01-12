interface ToolbarProps {
    onExecute: () => void;
    onFormat?: () => void;
    onExplain?: () => void;
    onSave?: () => void;
    onClear?: () => void;
    executing: boolean;
    disabled: boolean;
    executionTime?: number;
    success?: boolean;
}

/**
 * 工具栏组件
 * 提供SQL执行、格式化、解释等操作按钮
 */
export default function Toolbar({
    onExecute,
    onFormat,
    onExplain,
    onSave,
    onClear,
    executing,
    disabled,
    executionTime,
    success,
}: ToolbarProps) {
    return (
        <div className="flex justify-between items-center mb-3">
            <div className="flex space-x-2">
                <button
                    onClick={onExecute}
                    disabled={executing || disabled}
                    className={`px-4 py-2 text-sm text-white rounded flex items-center ${executing || disabled
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                >
                    {executing ? (
                        <>
                            <div className="animate-spin rounded-full h-3 w-3 border-2 border-white mr-2" />
                            执行中...
                        </>
                    ) : (
                        <>
                            <i className="fa-solid fa-play mr-2" />
                            执行
                        </>
                    )}
                </button>

                {onSave && (
                    <button
                        onClick={onSave}
                        disabled={disabled}
                        className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-300 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                        title="保存查询"
                    >
                        <i className="fa-solid fa-save mr-1" />
                        保存
                    </button>
                )}

                {onClear && (
                    <button
                        onClick={onClear}
                        className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-300 dark:hover:bg-gray-600 flex items-center"
                        title="清除编辑器"
                    >
                        <i className="fa-solid fa-eraser mr-1" />
                        清除
                    </button>
                )}

                {onFormat && (
                    <button
                        onClick={onFormat}
                        className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-300 dark:hover:bg-gray-600"
                    >
                        格式化
                    </button>
                )}

                {onExplain && (
                    <button
                        onClick={onExplain}
                        className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-300 dark:hover:bg-gray-600"
                    >
                        解释
                    </button>
                )}
            </div>

            {executionTime !== undefined && success !== undefined && (
                <div className={`text-sm ${success ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                    {success ? '执行成功' : '执行失败'}
                    {` (${executionTime.toFixed(3)}s)`}
                </div>
            )}
        </div>
    );
}


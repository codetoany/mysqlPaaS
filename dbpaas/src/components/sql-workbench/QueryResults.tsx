import { useState, useEffect } from 'react';
import { SQLExecutionResult } from '@/api/sqlService';

interface QueryResultsProps {
    result: SQLExecutionResult | null;
    selectedDb: string;
}

/**
 * 查询结果展示组件
 * 显示SQL执行结果,包括表格数据、错误信息和执行统计
 */
export default function QueryResults({ result, selectedDb }: QueryResultsProps) {
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // 当结果改变时重置分页
    useEffect(() => {
        setCurrentPage(1);
    }, [result]);

    if (!result) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                在此处查看执行结果
            </div>
        );
    }

    // 显示错误信息
    if (result.error) {
        return (
            <div className="p-4 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20">
                <p className="font-semibold mb-1">执行出错:</p>
                <pre className="text-xs whitespace-pre-wrap">{result.error}</pre>
            </div>
        );
    }

    // 显示表格数据
    if (result.data && result.columns) {
        const totalItems = result.data.length;
        const totalPages = Math.ceil(totalItems / pageSize);
        const startIndex = (currentPage - 1) * pageSize;
        const endIndex = startIndex + pageSize;
        const currentData = result.data.slice(startIndex, endIndex);

        return (
            <div className="flex flex-col h-full">
                <div className="flex-1 overflow-auto">
                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-100 dark:bg-gray-700/50 sticky top-0 z-10">
                            <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap bg-gray-100 dark:bg-gray-800 w-10">
                                    #
                                </th>
                                {result.columns.map((col, idx) => (
                                    <th
                                        key={idx}
                                        className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap bg-gray-100 dark:bg-gray-800"
                                    >
                                        {col}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                            {currentData.length > 0 ? (
                                currentData.map((row, rowIdx) => (
                                    <tr
                                        key={startIndex + rowIdx}
                                        className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150"
                                    >
                                        <td className="px-4 py-2 whitespace-nowrap text-xs text-gray-400">
                                            {startIndex + rowIdx + 1}
                                        </td>
                                        {result.columns!.map((col, colIdx) => (
                                            <td
                                                key={colIdx}
                                                className="px-4 py-2 whitespace-nowrap text-sm text-gray-900 dark:text-white"
                                            >
                                                {row[col] !== null ? (
                                                    String(row[col])
                                                ) : (
                                                    <span className="text-gray-400 italic">NULL</span>
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={result.columns.length + 1}
                                        className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400"
                                    >
                                        无数据返回
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* 分页控件 */}
                {totalItems > 0 && (
                    <div className="flex items-center justify-between px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                        <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-gray-400">
                            <span>
                                显示 {startIndex + 1} - {Math.min(endIndex, totalItems)} 条，共 {totalItems} 条
                            </span>
                            <select
                                value={pageSize}
                                onChange={(e) => setPageSize(Number(e.target.value))}
                                className="ml-2 border border-gray-300 dark:border-gray-600 rounded px-1 py-0.5 bg-white dark:bg-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                                <option value={10}>10条/页</option>
                                <option value={20}>20条/页</option>
                                <option value={50}>50条/页</option>
                                <option value={100}>100条/页</option>
                            </select>
                        </div>
                        <div className="flex space-x-1">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded hover:bg-white dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <i className="fa-solid fa-chevron-left" />
                            </button>
                            <span className="px-2 py-1 text-xs">
                                {currentPage} / {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded hover:bg-white dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <i className="fa-solid fa-chevron-right" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // 显示非查询语句的执行结果(INSERT, UPDATE, DELETE等)
    return (
        <div className="p-4 text-green-600 dark:text-green-400">
            <i className="fa-solid fa-check-circle mr-2" />
            执行成功，受影响行数: {result.affectedRows || 0}
            <span className="text-gray-400 ml-2 text-xs">
                [当前库: {selectedDb}]
            </span>
        </div>
    );
}

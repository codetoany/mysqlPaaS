import { useState, useEffect } from 'react';
import { executeSQL } from '@/api/sqlService';

interface TableInfo {
    name: string;
    type: 'table' | 'view';
}

interface DatabaseNode {
    name: string;
    tables: TableInfo[];
    expanded: boolean;
}

interface TableExplorerProps {
    instanceId: string;
    databases: string[];
    selectedDb: string;
    onSelectDatabase: (db: string) => void;
    onTableClick: (table: string) => void;
    onGenerateSelect: (table: string) => void;
}

/**
 * 数据库表浏览器组件
 * 树形展示数据库和表，类似 Navicat 的左侧面板
 */
export default function TableExplorer({
    instanceId,
    databases,
    selectedDb,
    onSelectDatabase,
    onTableClick,
    onGenerateSelect,
}: TableExplorerProps) {
    const [databaseNodes, setDatabaseNodes] = useState<Record<string, DatabaseNode>>({});
    const [loadingTables, setLoadingTables] = useState<string | null>(null);

    // 初始化数据库节点 - 每次 databases 变化时更新
    useEffect(() => {
        setDatabaseNodes(prevNodes => {
            const newNodes: Record<string, DatabaseNode> = {};

            databases.forEach(db => {
                // 如果节点已存在，保留其状态
                if (prevNodes[db]) {
                    newNodes[db] = prevNodes[db];
                } else {
                    // 新节点，默认不展开
                    newNodes[db] = {
                        name: db,
                        tables: [],
                        expanded: false,
                    };
                }
            });

            return newNodes;
        });
    }, [databases]);

    // 获取数据库的表列表
    const fetchTables = async (database: string) => {
        setLoadingTables(database);
        try {
            const result = await executeSQL({
                instanceId,
                sql: 'SHOW TABLES',
                database,
            });

            if (result.success && result.data) {
                const tables: TableInfo[] = result.data.map((row: any) => ({
                    name: Object.values(row)[0] as string,
                    type: 'table' as const,
                }));

                setDatabaseNodes(prev => ({
                    ...prev,
                    [database]: {
                        ...prev[database],
                        tables,
                    },
                }));
            }
        } catch (error) {
            console.error('Failed to fetch tables:', error);
        } finally {
            setLoadingTables(null);
        }
    };

    // 切换数据库展开/收起
    const toggleDatabase = async (database: string) => {
        const node = databaseNodes[database];
        const willExpand = !node.expanded;

        setDatabaseNodes(prev => ({
            ...prev,
            [database]: {
                ...prev[database],
                expanded: willExpand,
            },
        }));

        // 如果展开且还没有加载表，则加载
        if (willExpand && node.tables.length === 0) {
            await fetchTables(database);
        }
    };

    // 处理表右键菜单
    const handleTableContextMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        // 可以在这里添加右键菜单功能
    };

    return (
        <div className="h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
            {/* 标题栏 */}
            <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white flex items-center">
                    <i className="fa-solid fa-database mr-2 text-blue-600 dark:text-blue-400" />
                    数据库
                </h3>
            </div>

            {/* 数据库树 */}
            <div className="flex-1 overflow-y-auto">
                {databases.length === 0 ? (
                    <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                        没有可用的数据库
                    </div>
                ) : (
                    <div className="py-1">
                        {databases.map(db => {
                            const node = databaseNodes[db];
                            if (!node) return null;

                            return (
                                <div key={db} className="select-none">
                                    {/* 数据库节点 */}
                                    <div
                                        onClick={() => {
                                            onSelectDatabase(db);
                                            toggleDatabase(db);
                                        }}
                                        className={`px-3 py-1.5 flex items-center cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 ${selectedDb === db ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                                            }`}
                                    >
                                        <i
                                            className={`fa-solid fa-chevron-${node.expanded ? 'down' : 'right'
                                                } text-xs text-gray-400 w-3 mr-1`}
                                        />
                                        <i className="fa-solid fa-database text-sm text-blue-600 dark:text-blue-400 mr-2" />
                                        <span className={`text-sm ${selectedDb === db
                                            ? 'text-blue-700 dark:text-blue-300 font-medium'
                                            : 'text-gray-900 dark:text-white'
                                            }`}>
                                            {db}
                                        </span>
                                        {loadingTables === db && (
                                            <div className="ml-auto">
                                                <div className="animate-spin rounded-full h-3 w-3 border-2 border-blue-500 border-t-transparent" />
                                            </div>
                                        )}
                                    </div>

                                    {/* 表列表 */}
                                    {node.expanded && (
                                        <div className="ml-4">
                                            {node.tables.length === 0 && loadingTables !== db ? (
                                                <div className="px-3 py-1 text-xs text-gray-500 dark:text-gray-400">
                                                    没有表
                                                </div>
                                            ) : (
                                                node.tables.map(table => (
                                                    <div
                                                        key={table.name}
                                                        onClick={() => onTableClick(table.name)}
                                                        onContextMenu={handleTableContextMenu}
                                                        onDoubleClick={() => onGenerateSelect(table.name)}
                                                        className="px-3 py-1 flex items-center cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 group"
                                                        title={`双击生成 SELECT 语句`}
                                                    >
                                                        <i className="fa-solid fa-table text-xs text-gray-500 dark:text-gray-400 mr-2" />
                                                        <span className="text-sm text-gray-700 dark:text-gray-300">
                                                            {table.name}
                                                        </span>
                                                        <i className="fa-solid fa-chevron-right text-xs text-gray-400 ml-auto opacity-0 group-hover:opacity-100" />
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* 底部提示 */}
            <div className="px-3 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                <div className="text-xs text-gray-500 dark:text-gray-400">
                    <i className="fa-solid fa-lightbulb mr-1" />
                    双击表名生成查询
                </div>
            </div>
        </div>
    );
}

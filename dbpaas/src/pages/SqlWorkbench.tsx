import { useEffect, useState } from 'react';
import { useConnection } from '@/hooks/useConnection';
import { useDatabaseList } from '@/hooks/useDatabaseList';
import { useSQLExecution } from '@/hooks/useSQLExecution';
import { useQueryHistory, useSavedQueries } from '@/hooks/sql-workbench';
import {
  SQLEditor,
  Toolbar,
  DatabaseSelector,
  QueryResults,
  ConnectionInfo,
  QueryHistory,
  SavedQueries,
  TableExplorer,
} from '@/components/sql-workbench';

/**
 * SQL 工作台页面 - Navicat 风格
 * 提供SQL查询编辑、执行和结果展示功能
 */
export default function SqlWorkbench() {
  const [sqlContent, setSqlContent] = useState('SHOW DATABASES;');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSavedQueriesOpen, setIsSavedQueriesOpen] = useState(true);

  // 使用自定义Hooks管理状态和逻辑
  const {
    connectedInstance,
    loading: connectionLoading,
    checkConnection,
  } = useConnection();

  const {
    databases,
    selectedDb,
    setSelectedDb,
    fetchDatabases,
    loading: dbListLoading,
  } = useDatabaseList('mysql');

  const {
    result: queryResult,
    isExecuting,
    executeQuery,
    clearResult,
  } = useSQLExecution();

  // 查询历史
  const {
    history,
    addHistory,
    clearHistory,
  } = useQueryHistory();

  // 保存的查询
  const {
    queries: savedQueries,
    addQuery: addSavedQuery,
    deleteQuery: deleteSavedQuery,
  } = useSavedQueries();

  // 检查连接并获取数据库列表
  useEffect(() => {
    const initConnection = async () => {
      const isConnected = await checkConnection();
      if (isConnected && connectedInstance?.id) {
        await fetchDatabases(connectedInstance.id);
      }
    };

    initConnection();
  }, []);

  // 当connectedInstance更新后获取数据库列表
  useEffect(() => {
    if (connectedInstance?.id && databases.length === 1) {
      fetchDatabases(connectedInstance.id);
    }
  }, [connectedInstance]);

  // 执行SQL
  const handleExecuteSQL = async () => {
    if (!connectedInstance?.id) return;

    const startTime = Date.now();
    const result = await executeQuery(
      connectedInstance.id,
      sqlContent,
      selectedDb
    );
    const executionTime = (Date.now() - startTime) / 1000;

    // 添加到历史记录
    addHistory({
      sql: sqlContent,
      database: selectedDb,
      success: result?.success || false,
      executionTime: result?.executionTime || executionTime,
      error: result?.error,
    });

    // 如果执行的是 SHOW DATABASES,自动更新数据库列表
    if (result?.success && sqlContent.trim().match(/^SHOW\s+DATABASES\s*;?$/i)) {
      if (result.data && result.data.length > 0) {
        if (connectedInstance.id) {
          // 触发刷新以更新下拉列表
          await fetchDatabases(connectedInstance.id);
        }
      }
    }
  };

  // 刷新数据库列表
  const handleRefreshDatabases = () => {
    if (connectedInstance?.id) {
      fetchDatabases(connectedInstance.id);
    }
  };

  // 从历史记录选择查询
  const handleSelectFromHistory = (sql: string) => {
    setSqlContent(sql);
  };

  // 从保存的查询选择
  const handleSelectFromSaved = (sql: string) => {
    setSqlContent(sql);
  };

  // 从表浏览器生成 SELECT 语句
  const handleGenerateSelect = (tableName: string) => {
    const sql = `SELECT * FROM \`${tableName}\` LIMIT 100;`;
    setSqlContent(sql);
  };

  // 清除编辑器
  const handleClear = () => {
    if (window.confirm('确定要清除当前的 SQL 内容吗？')) {
      setSqlContent('');
      clearResult(); // 同时清除查询结果
    }
  };

  // 加载中状态
  if (connectionLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mb-4" />
          <p className="text-gray-500 dark:text-gray-400">
            正在验证数据库连接...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* 连接信息栏 */}
      <ConnectionInfo
        instance={connectedInstance as any}
        loading={connectionLoading}
      />

      {/* 主要内容区 - Navicat 风格的三栏布局 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧边栏 - 数据库和表浏览器 */}
        <div className="w-64 flex-shrink-0 bg-white dark:bg-gray-800">
          {connectedInstance?.id && (
            <TableExplorer
              instanceId={connectedInstance.id}
              databases={databases}
              selectedDb={selectedDb}
              onSelectDatabase={setSelectedDb}
              onTableClick={(table) => console.log('Table clicked:', table)}
              onGenerateSelect={handleGenerateSelect}
            />
          )}
        </div>

        {/* 中间主编辑区 */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* SQL 编辑器区域 */}
          <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
            <div className="p-4">
              {/* 数据库选择器 */}
              <div className="mb-3">
                <DatabaseSelector
                  databases={databases}
                  selectedDb={selectedDb}
                  onChange={setSelectedDb}
                  onRefresh={handleRefreshDatabases}
                  loading={dbListLoading}
                />
              </div>

              {/* 工具栏 */}
              <Toolbar
                onExecute={handleExecuteSQL}
                onSave={() => setIsSavedQueriesOpen(true)}
                onClear={handleClear}
                executing={isExecuting}
                disabled={!sqlContent.trim()}
                executionTime={queryResult?.executionTime}
                success={queryResult?.success}
              />

              {/* SQL 编辑器 */}
              <SQLEditor
                value={sqlContent}
                onChange={setSqlContent}
                onExecute={handleExecuteSQL}
                executing={isExecuting}
              />
            </div>
          </div>

          {/* 查询结果区域 */}
          <div className="flex-1 overflow-auto p-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 h-full flex flex-col">
              <div className="flex justify-between items-center px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center">
                  <i className="fa-solid fa-table-list mr-2 text-blue-600 dark:text-blue-400" />
                  查询结果
                </h3>
                {queryResult?.data && (
                  <div className="flex items-center space-x-3">
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      <i className="fa-solid fa-check-circle text-green-500 mr-1" />
                      {queryResult.data.length} 行
                    </span>
                    {queryResult.executionTime && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        <i className="fa-solid fa-clock mr-1" />
                        {queryResult.executionTime.toFixed(3)}s
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-auto flex-1">
                <QueryResults result={queryResult} selectedDb={selectedDb} />
              </div>
            </div>
          </div>

          {/* 底部查询历史面板 */}
          <QueryHistory
            history={history}
            onSelectQuery={handleSelectFromHistory}
            onClear={clearHistory}
            isOpen={isHistoryOpen}
            onToggle={() => setIsHistoryOpen(!isHistoryOpen)}
          />
        </div>

        {/* 右侧边栏 - 保存的查询（可选） */}
        {isSavedQueriesOpen && (
          <div className="w-64 flex-shrink-0">
            <div className="h-full bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white flex items-center">
                  <i className="fa-solid fa-bookmark mr-2 text-purple-600 dark:text-purple-400" />
                  保存的查询
                </h3>
                <button
                  onClick={() => setIsSavedQueriesOpen(false)}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  title="关闭"
                >
                  <i className="fa-solid fa-times text-sm" />
                </button>
              </div>
              <SavedQueries
                queries={savedQueries}
                onSelectQuery={handleSelectFromSaved}
                onSave={addSavedQuery}
                onDelete={deleteSavedQuery}
                currentSQL={sqlContent}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
import { useState } from 'react';
import Users from './Users';
import Groups from './Groups';

export default function UserGroupManagement() {
  const [activeTab, setActiveTab] = useState('users');

  return (
    <div className="space-y-6">
      {/* 页面标题和操作按钮 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">用户与组管理</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">管理系统用户和用户组</p>
        </div>
      </div>
      
      {/* 标签页切换 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <div className="flex">
            <button
              onClick={() => setActiveTab('users')}
              className={`px-6 py-4 text-sm font-medium ${
                activeTab === 'users' 
                  ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400' 
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              用户管理
            </button>
            <button
              onClick={() => setActiveTab('groups')}
              className={`px-6 py-4 text-sm font-medium ${
                activeTab === 'groups' 
                  ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400' 
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              组管理
            </button>
          </div>
        </div>
        
        {/* 标签页内容 */}
        <div className="p-1">
          {activeTab === 'users' && <Users />}
          {activeTab === 'groups' && <Groups />}
        </div>
      </div>
    </div>
  );
}
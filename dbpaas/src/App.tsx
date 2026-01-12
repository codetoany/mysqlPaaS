import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Home from './pages/Home';
import Instances from './pages/Instances';
import InstanceDetail from './pages/InstanceDetail';
import Monitoring from './pages/Monitoring';
import Backup from './pages/Backup';
import Groups from './pages/Groups';
import UserGroupManagement from './pages/UserGroupManagement';
import Users from './pages/Users';
import Settings from './pages/Settings';
import SqlWorkbench from './pages/SqlWorkbench';
import AlertRules from './pages/AlertRules';
import AlertEvents from './pages/AlertEvents';
import AlertConfig from './pages/AlertConfig';
import MainLayout from './components/layout/MainLayout';
import { Empty } from './components/Empty';

import { useContext } from 'react';

import { AuthContext } from '@/contexts/authContext';

// 保护路由组件 - 确保认证状态正确处理
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading, user } = useContext(AuthContext);
  
  // 认证状态仍在加载中，显示加载提示
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500 dark:text-gray-400">验证身份中...</p>
        </div>
      </div>
    );
  }
  
  // 简化认证检查，只要有用户信息就认为已认证
  const isEffectivelyAuthenticated = isAuthenticated && !!user;
  
  // 认证失败，重定向到登录页
  if (!isEffectivelyAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  // 认证成功，渲染受保护内容
  return <MainLayout>{children}</MainLayout>;
};

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/instances" element={<ProtectedRoute><Instances /></ProtectedRoute>} />
      <Route path="/instances/:id" element={<ProtectedRoute><InstanceDetail /></ProtectedRoute>} />
      <Route path="/monitoring" element={<ProtectedRoute><Monitoring /></ProtectedRoute>} />
      <Route path="/backup" element={<ProtectedRoute><Backup /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="/user-group-management" element={<ProtectedRoute><UserGroupManagement /></ProtectedRoute>} />
      <Route path="/home" element={<ProtectedRoute><Home /></ProtectedRoute>} />
      <Route path="/sql-workbench" element={<ProtectedRoute><SqlWorkbench /></ProtectedRoute>} />
      <Route path="/alerts/rules" element={<ProtectedRoute><AlertRules /></ProtectedRoute>} />
      <Route path="/alerts/events" element={<ProtectedRoute><AlertEvents /></ProtectedRoute>} />
      <Route path="/alerts/config" element={<ProtectedRoute><AlertConfig /></ProtectedRoute>} />
      <Route path="/" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;
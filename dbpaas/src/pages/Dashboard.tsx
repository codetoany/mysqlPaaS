import { useContext } from 'react';
import { AuthContext, UserRole } from '@/contexts/authContext';
import MainLayout from '@/components/layout/MainLayout';
import SystemAdminDashboard from './dashboard/SystemAdminDashboard';
import GroupAdminDashboard from './dashboard/GroupAdminDashboard';
import MemberDashboard from './dashboard/MemberDashboard';
import { Navigate } from 'react-router-dom';

export default function Dashboard() {
  const { user, isAuthenticated } = useContext(AuthContext);

  // 如果未认证，重定向到登录页
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  // 根据用户角色渲染不同的仪表盘
  const renderDashboardByRole = () => {
    switch (user.role) {
      case 'system_admin':
        return <SystemAdminDashboard />;
      case 'group_admin':
        return <GroupAdminDashboard />;
      case 'member':
        return <MemberDashboard />;
      default:
        return <div>未授权访问</div>;
    }
  };

  return renderDashboardByRole();
}
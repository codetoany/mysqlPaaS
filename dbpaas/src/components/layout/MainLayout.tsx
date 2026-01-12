import { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from '@/contexts/authContext';
import Sidebar from './Sidebar';
import Header from './Header';

interface MainLayoutProps {
  children: React.ReactNode;
}

  export default function MainLayout({ children }: MainLayoutProps) {
    const { isAuthenticated, loading, user } = useContext(AuthContext);

     // 认证状态正在加载中，显示加载提示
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

     // 信任ProtectedRoute的认证检查，这里不再重复检查
     if (!isAuthenticated) {
       console.log('User not authenticated, redirecting to login');
       return <Navigate to="/login" replace />;
     }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* 侧边栏 */}
      <Sidebar />
      
      {/* 主内容区 */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 顶部导航 */}
        <Header />
        
        {/* 页面内容 */}
        <main className="flex-1 overflow-y-auto bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
import { useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '@/contexts/authContext';
import { useTheme } from '@/hooks/useTheme';
import { toast } from 'sonner';

export default function Header() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  useEffect(() => {
    if (user) {
      loadNotifications();
    }
  }, [user]);

  const loadNotifications = async () => {
    try {
      // 动态导入以避免循环依赖问题
      const { getNotifications } = await import('@/api/dashboardService');
      const res = await getNotifications({ page: 1, size: 5 }) as any;

      // 处理响应格式 (适配拦截器处理后的数据)
      const items = res.items || [];
      const count = res.unreadCount || 0;

      setNotifications(items.map((item: any) => ({
        id: item.id,
        title: item.title,
        message: item.message,
        time: item.createdAt, // 后端已格式化
        read: item.status === 'read',
        type: mapNotificationType(item.type)
      })));
      setUnreadCount(count);
    } catch (error) {
      console.error('Failed to load notifications:', error);
    }
  };

  // 标记所有通知为已读
  const handleMarkAllRead = async () => {
    try {
      const { markAllNotificationsRead } = await import('@/api/notificationService');
      await markAllNotificationsRead();
      toast.success('已标记所有通知为已读');
      // 重新加载通知
      loadNotifications();
    } catch (error) {
      console.error('Failed to mark all as read:', error);
      toast.error('标记失败');
    }
  };

  // 查看所有通知
  const handleViewAll = () => {
    setNotificationsOpen(false);
    navigate('/notifications');
  };

  // 清空通知（可选功能）
  const handleClearAll = async () => {
    if (!confirm('确定要清空所有通知吗？此操作不可恢复。')) return;

    try {
      const { clearNotifications } = await import('@/api/notificationService');
      await clearNotifications();
      toast.success('已清空所有通知');
      // 重新加载通知
      loadNotifications();
    } catch (error) {
      console.error('Failed to clear notifications:', error);
      toast.error('清空失败');
    }
  };

  const mapNotificationType = (type: string) => {
    switch (type) {
      case 'backup': return 'info';
      case 'alert': return 'warning';
      case 'security': return 'error';
      default: return 'success';
    }
  };

  return (
    <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm z-10">
      <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            {/* 面包屑导航 */}
            <nav className="flex items-center text-sm font-medium text-gray-500 dark:text-gray-400">
              <button
                onClick={() => navigate('/dashboard')}
                className="hover:text-blue-600 dark:hover:text-blue-400 mr-2"
              >
                <i className="fa-solid fa-home"></i>
              </button>
              <i className="fa-solid fa-chevron-right text-xs mx-2"></i>
              <span className="text-gray-700 dark:text-gray-300">当前页面</span>
            </nav>
          </div>

          <div className="flex items-center space-x-4">
            {/* 搜索框 */}
            <div className="relative hidden md:block">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <i className="fa-solid fa-search text-gray-400"></i>
              </div>
              <input
                type="text"
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md leading-5 bg-white dark:bg-gray-700 placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                placeholder="搜索..."
              />
            </div>

            {/* 主题切换按钮 */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              title={theme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
            >
              {theme === 'light' ? (
                <i className="fa-solid fa-moon"></i>
              ) : (
                <i className="fa-solid fa-sun"></i>
              )}
            </button>

            {/* 通知按钮 */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 relative"
                title="通知"
              >
                <i className="fa-solid fa-bell"></i>
                {unreadCount > 0 && (
                  <span className="absolute top-0 right-0 block h-4 w-4 rounded-full bg-red-500 text-white text-xs flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* 通知下拉菜单 */}
              {notificationsOpen && (
                <div className="origin-top-right absolute right-0 mt-2 w-80 rounded-md shadow-lg bg-white dark:bg-gray-800 ring-1 ring-black ring-opacity-5 z-50">
                  <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                    <div className="flex justify-between items-center">
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">通知</h3>
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                      >
                        全部标为已读
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">暂无通知</div>
                    ) : (
                      notifications.map(notification => (
                        <div
                          key={notification.id}
                          className={`p-4 border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 ${!notification.read ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                        >
                          <div className="flex">
                            <div className={`flex-shrink-0 mt-0.5 mr-3 w-2 h-2 rounded-full ${notification.type === 'success' ? 'bg-green-500' :
                              notification.type === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'
                              }`}></div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-gray-900 dark:text-white">{notification.title}</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{notification.message}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{notification.time}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="p-3 border-t border-gray-200 dark:border-gray-700 flex gap-2">
                    <button
                      onClick={handleViewAll}
                      className="flex-1 text-center text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                    >
                      查看所有通知
                    </button>
                    <button
                      onClick={handleClearAll}
                      className="flex-1 text-center text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300"
                    >
                      清空消息
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 帮助按钮 */}
            <button
              className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              title="帮助"
              onClick={() => toast.info('帮助中心功能即将上线')}
            >
              <i className="fa-solid fa-question-circle"></i>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
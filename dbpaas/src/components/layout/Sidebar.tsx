import { useContext, useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthContext, UserRole } from '@/contexts/authContext';
import { cn } from '@/lib/utils';

// 定义导航项接口
interface NavItem {
  label: string;
  path: string;
  icon: string;
  roles: UserRole[];
  subItems?: NavItem[];
}

// 导航菜单配置
const navItems: NavItem[] = [
  {
    label: '仪表盘',
    path: '/dashboard',
    icon: 'fa-tachometer-alt',
    roles: ['system_admin', 'group_admin', 'member']
  },
  {
    label: '实例管理',
    path: '/instances',
    icon: 'fa-database',
    roles: ['system_admin', 'group_admin', 'member']
  },
  {
    label: '监控中心',
    path: '/monitoring',
    icon: 'fa-chart-line',
    roles: ['system_admin', 'group_admin']
  },
  {
    label: '告警管理',
    path: '/alerts',
    icon: 'fa-bell',
    roles: ['system_admin', 'group_admin'],
    subItems: [
      {
        label: '告警规则',
        path: '/alerts/rules',
        icon: 'fa-list-check',
        roles: ['system_admin', 'group_admin']
      },
      {
        label: '告警事件',
        path: '/alerts/events',
        icon: 'fa-exclamation-triangle',
        roles: ['system_admin', 'group_admin']
      },
      {
        label: '告警配置',
        path: '/alerts/config',
        icon: 'fa-sliders',
        roles: ['system_admin']
      }
    ]
  },
  {
    label: '备份恢复',
    path: '/backup',
    icon: 'fa-archive',
    roles: ['system_admin', 'group_admin', 'member']
  },
  {
    label: '用户与组管理',
    path: '/user-group-management',
    icon: 'fa-users-cog',
    roles: ['system_admin']
  },
  {
    label: '系统设置',
    path: '/settings',
    icon: 'fa-cog',
    roles: ['system_admin']
  }
];

export default function Sidebar() {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // 根据用户角色过滤导航项
  const filteredNavItems = user 
    ? navItems.filter(item => item.roles.includes(user.role))
    : [];

  // 处理子菜单展开/折叠
  const toggleSubMenu = (path: string) => {
    setExpandedItems(prev => 
      prev.includes(path)
        ? prev.filter(item => item !== path)
        : [...prev, path]
    );
  };

  // 处理登出
  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // 在移动设备上点击菜单项后关闭菜单
  const handleNavItemClick = () => {
    if (window.innerWidth < 768) {
      setIsMobileMenuOpen(false);
    }
  };

  // 检测屏幕尺寸变化，在大屏幕上自动展开菜单
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileMenuOpen(true);
      } else {
        setIsMobileMenuOpen(false);
      }
    };

    // 初始化
    handleResize();
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 渲染导航项
  const renderNavItems = (items: NavItem[]) => {
    return items.map((item) => {
      const isActive = location.pathname.startsWith(item.path);
      const hasSubItems = !!item.subItems && item.subItems.length > 0;
      const isExpanded = expandedItems.includes(item.path);

      return (
        <li key={item.path} className="mb-1">
          <button
            onClick={() => {
              if (hasSubItems) {
                toggleSubMenu(item.path);
              } else {
                navigate(item.path);
                handleNavItemClick();
              }
            }}
            className={cn(
              "flex items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-all duration-200",
              isActive 
                ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" 
                : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700/50"
            )}
          >
            <i className={`fa-solid ${item.icon} w-5 h-5 mr-3`}></i>
            <span>{item.label}</span>
            
            {hasSubItems && (
              <i className={`fa-solid ml-auto transition-transform duration-200 ${isExpanded ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
            )}
          </button>
          
          {hasSubItems && isExpanded && (
            <ul className="pl-10 mt-0 space-y-0">
              {renderNavItems(item.subItems!)}
            </ul>
          )}
        </li>
      );
    });
  };

  if (!user) return null;

  return (
    <div className="flex h-full flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700">
      {/* 移动端菜单按钮 */}
      <div className="md:hidden flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center">
          <i className="fa-solid fa-database text-blue-600 dark:text-blue-400 text-xl mr-2"></i>
          <h1 className="text-lg font-semibold text-gray-900 dark:text-white">DBaaS平台</h1>
        </div>
        <button 
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <i className="fa-solid fa-bars text-xl"></i>
        </button>
      </div>
      
      {/* 侧边栏内容 */}
      <div className={cn(
        "flex-1 flex flex-col overflow-y-auto",
        !isMobileMenuOpen && "md:flex hidden"
      )}>
        {/* 品牌标识 */}
        <div className="hidden md:flex items-center justify-center p-6 border-b border-gray-200 dark:border-gray-700">
          <i className="fa-solid fa-database text-blue-600 dark:text-blue-400 text-2xl mr-2"></i>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">DBaaS平台</h1>
        </div>
        
        {/* 导航菜单 */}
        <nav className="flex-1 px-2 py-4 space-y-1">
          <ul className="space-y-1">
            {renderNavItems(filteredNavItems)}
          </ul>
        </nav>
        
        {/* 用户信息 */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                <i className="fa-solid fa-user text-blue-600 dark:text-blue-400"></i>
              </div>
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-900 dark:text-white">{user.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">
                {user.role === 'system_admin' ? '系统管理员' : 
                 user.role === 'group_admin' ? '组管理员' : '普通成员'}
              </p>
              {user.groupName && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  组: {user.groupName}
                </p>
              )}
            </div>
            <button
              onClick={handleLogout}
              className="ml-auto text-gray-400 hover:text-gray-500 dark:text-gray-500 dark:hover:text-gray-400"
              title="退出登录"
            >
              <i className="fa-solid fa-sign-out-alt"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
import { useState, useEffect, ReactNode } from "react";
import { AuthContext, AuthContextType, User, UserRole } from "./authContext";
import { login as apiLogin, logout as apiLogout, getCurrentUser } from "../api/authService";
import { toast } from 'sonner';

// Helper to normalize backend roles to frontend roles
const normalizeRole = (role: string): UserRole => {
  if (role === 'admin') return 'system_admin';
  if (role === 'user') return 'member';
  if (role === 'system_admin' || role === 'group_admin' || role === 'member') return role;
  return 'member'; // Fallback
};

// AuthProvider组件
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // 初始化时检查本地存储中的用户信息
  useEffect(() => {
    const initAuth = async () => {
      try {
        const token = localStorage.getItem('token');
        if (token) {
          // 验证token有效性并获取最新用户信息
          try {
            const userInfo = await getCurrentUser();
            // 规范化角色
            const normalizedRole = normalizeRole(userInfo.role);
            const userWithTypedRole = { ...userInfo, role: normalizedRole };
            setIsAuthenticated(true);
            setUser(userWithTypedRole);
          } catch (error) {
            console.error('Token validation failed:', error);
            // Token无效，清除本地存储
            localStorage.removeItem('token');
            localStorage.removeItem('currentUser');
          }
        }
      } catch (error) {
        console.error('Authentication initialization error:', error);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  // 登录方法
  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = await apiLogin({ username, password });

      if (response && response.token) {
        // 保存用户信息和token到本地存储
        localStorage.setItem('token', response.token);
        localStorage.setItem('currentUser', JSON.stringify(response.user));

        // 更新状态，处理类型不匹配
        const normalizedRole = normalizeRole(response.user.role);
        const userWithTypedRole = { ...response.user, role: normalizedRole };

        setIsAuthenticated(true);
        setUser(userWithTypedRole);
        toast.success('登录成功');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login failed:', error);
      // 错误已在request.ts拦截器中处理或显示
      return false;
    }
  };

  // 登出方法
  const logout = () => {
    // 调用API登出（可选，取决于后端是否需要使token失效）
    apiLogout().catch(err => console.error('Logout API failed:', err));

    // 清除本地存储
    localStorage.removeItem('currentUser');
    localStorage.removeItem('token');

    // 更新状态
    setIsAuthenticated(false);
    setUser(null);
    toast.success('已退出登录');
  };

  // 检查持久化认证状态
  const checkPersistentAuth = async (): Promise<boolean> => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return false;
      const userInfo = await getCurrentUser();
      // 规范化角色
      const normalizedRole = normalizeRole(userInfo.role);
      const userWithTypedRole = { ...userInfo, role: normalizedRole };
      setIsAuthenticated(true);
      setUser(userWithTypedRole);
      return true;
    } catch (error) {
      return false;
    }
  };

  const value: AuthContextType = {
    isAuthenticated,
    user,
    loading,
    setIsAuthenticated,
    setUser,
    login,
    logout,
    checkPersistentAuth
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
import { createContext } from "react";

// 定义用户角色类型
export type UserRole = 'system_admin' | 'group_admin' | 'member';

// 定义用户类型
export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  groupId?: string;
  groupName?: string;
}

// 定义AuthContext接口
export interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  loading: boolean;
  setIsAuthenticated: (value: boolean) => void;
  setUser: (user: User | null) => void;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  // 添加持久化状态检查方法
  checkPersistentAuth: () => Promise<boolean>;
}

// 创建AuthContext
export const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  user: null,
  setIsAuthenticated: () => {},
  setUser: () => {},
  login: async () => false,
  logout: () => {},
});
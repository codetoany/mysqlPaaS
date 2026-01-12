import axios from 'axios';
import type { AxiosResponse, AxiosError } from 'axios';
import { toast } from 'sonner';
import { ApiResponse, ApiError } from '@/lib/utils';

// 创建axios实例
const request = axios.create({
  baseURL: '/api/v1',
  timeout: 30000, // 增加到30秒，以支持删除主备实例等耗时操作
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
request.interceptors.request.use(
  (config) => {
    // 添加认证令牌
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
request.interceptors.response.use(
  (response: AxiosResponse<ApiResponse<any>>) => {
    // 只返回data部分
    return response.data.data;
  },
  (error: AxiosError<ApiResponse<any>>) => {
    const response = error.response;

    // 打印详细的错误信息以便调试
    console.error('API请求错误:', error);

    // 处理不同错误情况
    if (response) {
      const errorMsg = response.data?.message || '请求失败';

      // 未认证，重定向到登录页
      if (response.status === 401) {
        toast.error('认证已过期，请重新登录');
        localStorage.removeItem('currentUser');
        localStorage.removeItem('token');
        window.location.href = '/login';
      }
      // 权限不足
      else if (response.status === 403) {
        toast.error('没有权限执行此操作');
      }
      // 资源不存在
      else if (response.status === 404) {
        toast.error('请求的资源不存在');
      }
      // 服务器错误
      else if (response.status >= 500) {
        toast.error('服务器错误，请稍后重试');
      }
      // 其他错误
      else {
        toast.error(errorMsg);
      }

      // 抛出自定义错误
      throw new ApiError(errorMsg, response.status);
    } else if (error.request) {
      // 网络错误
      toast.error('网络错误，请检查网络连接');
      throw new ApiError('网络错误', 0);
    } else {
      // 请求配置错误
      toast.error('请求配置错误');
      throw new ApiError('请求配置错误', 0);
    }
  }
);

export default request;
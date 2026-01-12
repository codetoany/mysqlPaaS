import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

interface ConnectedInstance {
    id: string;
    name: string;
    [key: string]: any;
}

interface DBCredentials {
    username: string;
    password?: string;
    [key: string]: any;
}

interface UseConnectionReturn {
    connectedInstance: ConnectedInstance | null;
    isConnected: boolean;
    loading: boolean;
    checkConnection: () => Promise<boolean>;
    clearConnection: () => void;
}

/**
 * 连接管理 Hook
 * 负责检查、验证和清除数据库连接信息
 */
export const useConnection = (): UseConnectionReturn => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [connectedInstance, setConnectedInstance] = useState<ConnectedInstance | null>(null);
    const [isConnected, setIsConnected] = useState(false);

    // 清除连接信息
    const clearConnection = useCallback(() => {
        localStorage.removeItem('dbConnected');
        localStorage.removeItem('connectedInstance');
        localStorage.removeItem('dbCredentials');
        localStorage.removeItem('connectionTimestamp');
        setConnectedInstance(null);
        setIsConnected(false);
    }, []);

    // 检查连接状态
    const checkConnection = useCallback(async (): Promise<boolean> => {
        try {
            setLoading(true);

            // 检查基本连接状态
            const dbConnected = localStorage.getItem('dbConnected') === 'true';
            const connectedInstanceJson = localStorage.getItem('connectedInstance');

            console.log('连接状态检查:', {
                isConnected: dbConnected,
                hasInstance: !!connectedInstanceJson
            });

            if (!dbConnected || !connectedInstanceJson) {
                const errorMsg = !dbConnected ? '未找到连接状态' : '未找到实例信息';
                toast.error(`连接失败: ${errorMsg}`, { duration: 5000 });
                navigate('/instances');
                return false;
            }

            // 解析实例信息
            let instance: ConnectedInstance;
            try {
                instance = JSON.parse(connectedInstanceJson);
                if (!instance || typeof instance !== 'object' || !instance.name) {
                    throw new Error('实例信息格式无效');
                }
            } catch (parseError) {
                console.error('实例信息解析失败:', parseError);
                toast.error('实例信息损坏，请重新连接', { duration: 5000 });
                clearConnection();
                navigate('/instances');
                return false;
            }

            // 解析凭据信息
            let credentials: DBCredentials;
            try {
                const dbCredentialsJson = localStorage.getItem('dbCredentials');
                if (!dbCredentialsJson) {
                    throw new Error('数据库凭据不存在');
                }
                credentials = JSON.parse(dbCredentialsJson);
                if (!credentials || !credentials.username) {
                    throw new Error('凭据信息不完整');
                }
            } catch (parseError) {
                console.error('凭据信息解析失败:', parseError);
                toast.error('认证信息损坏，请重新连接', { duration: 5000 });
                clearConnection();
                navigate('/instances');
                return false;
            }

            // 连接验证成功
            setConnectedInstance(instance);
            setIsConnected(true);
            toast.success(`已成功连接到实例: ${instance.name}`, { duration: 3000 });
            return true;
        } catch (error) {
            console.error('数据库连接验证失败:', error);
            const errorMsg = error instanceof Error ? error.message : '连接验证失败';
            toast.error(`连接错误: ${errorMsg}`, { duration: 5000 });
            clearConnection();
            navigate('/instances');
            return false;
        } finally {
            setLoading(false);
        }
    }, [navigate, clearConnection]);

    return {
        connectedInstance,
        isConnected,
        loading,
        checkConnection,
        clearConnection,
    };
};

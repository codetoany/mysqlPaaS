import { useNavigate } from 'react-router-dom';
import { Instance } from '@/api/instanceService';

interface ConnectionInfoProps {
    instance: Instance | null;
    loading: boolean;
}

/**
 * 连接信息组件
 * 显示当前连接的数据库实例信息
 */
export default function ConnectionInfo({ instance, loading }: ConnectionInfoProps) {
    const navigate = useNavigate();

    // 退出连接，返回实例详情页
    const handleExit = () => {
        if (instance?.id) {
            navigate(`/instances/${instance.id}`);
        } else {
            navigate('/instances');
        }
    };

    if (loading) {
        return (
            <div className="bg-blue-50 dark:bg-blue-900/20 border-b border-blue-100 dark:border-blue-800 px-4 py-2">
                <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent mr-2" />
                    <span className="text-sm text-blue-700 dark:text-blue-300">正在连接...</span>
                </div>
            </div>
        );
    }

    if (!instance) {
        return (
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border-b border-yellow-100 dark:border-yellow-800 px-4 py-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center">
                        <i className="fa-solid fa-exclamation-triangle text-yellow-600 dark:text-yellow-400 mr-2" />
                        <span className="text-sm text-yellow-700 dark:text-yellow-300">
                            未连接到数据库实例
                        </span>
                    </div>
                    <button
                        onClick={() => navigate('/instances')}
                        className="px-3 py-1 text-sm bg-yellow-600 hover:bg-yellow-700 text-white rounded transition-colors"
                    >
                        <i className="fa-solid fa-arrow-left mr-1" />
                        返回实例列表
                    </button>
                </div>
            </div>
        );
    }

    // 获取状态样式
    const getStatusColor = (status: string) => {
        switch (status) {
            case 'running':
                return 'text-green-600 dark:text-green-400';
            case 'stopped':
                return 'text-gray-600 dark:text-gray-400';
            case 'error':
                return 'text-red-600 dark:text-red-400';
            default:
                return 'text-gray-600 dark:text-gray-400';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'running':
                return 'fa-circle-check';
            case 'stopped':
                return 'fa-circle-stop';
            case 'error':
                return 'fa-circle-exclamation';
            default:
                return 'fa-circle';
        }
    };

    const getStatusText = (status: string) => {
        switch (status) {
            case 'running':
                return '运行中';
            case 'stopped':
                return '已停止';
            case 'error':
                return '错误';
            default:
                return status;
        }
    };

    return (
        <div className="bg-green-50 dark:bg-green-900/20 border-b border-green-100 dark:border-green-800 px-4 py-2">
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <div className="flex items-center">
                        <i className="fa-solid fa-database text-green-600 dark:text-green-400 mr-2" />
                        <span className="text-sm font-medium text-green-900 dark:text-green-100">
                            {instance.name}
                        </span>
                    </div>

                    <div className="flex items-center">
                        <i className={`fa-solid ${getStatusIcon(instance.status)} ${getStatusColor(instance.status)} mr-1 text-xs`} />
                        <span className={`text-xs ${getStatusColor(instance.status)}`}>
                            {getStatusText(instance.status)}
                        </span>
                    </div>

                    <div className="text-xs text-gray-600 dark:text-gray-400">
                        <span className="mr-1">MySQL</span>
                        <span>{instance.version}</span>
                    </div>
                </div>

                <div className="flex items-center space-x-3">
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                        <i className="fa-solid fa-plug mr-1" />
                        已连接
                    </div>

                    {/* 退出按钮 */}
                    <button
                        onClick={handleExit}
                        className="px-3 py-1 text-sm bg-gray-500 hover:bg-gray-600 text-white rounded transition-colors flex items-center"
                        title="退出连接，返回实例详情"
                    >
                        <i className="fa-solid fa-right-from-bracket mr-1" />
                        退出
                    </button>
                </div>
            </div>
        </div>
    );
}


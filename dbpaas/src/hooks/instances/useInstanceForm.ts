import { useState } from 'react';
import { toast } from 'sonner';
import { createInstance, Instance } from '@/api/instanceService';

interface InstanceFormData {
    name: string;
    type: '单机' | '主备';
    version: string;
    storage: string;
    cpu: string;
    memory: string;
    rootPassword: string;
    charset: string;
    collation: string;
}

/**
 * 管理创建实例表单的 Hook
 * 包含表单数据、验证和提交逻辑
 */
export function useInstanceForm(instances: Instance[], fetchInstances: () => void) {
    const [formData, setFormData] = useState<InstanceFormData>({
        name: '',
        type: '单机',
        version: '8.0',
        storage: '50',
        cpu: '2',
        memory: '2',
        rootPassword: '',
        charset: 'utf8mb4',
        collation: 'utf8mb4_general_ci'
    });
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    // 表单变更处理
    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));

        // 清除对应字段的错误
        if (formErrors[name]) {
            setFormErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[name];
                return newErrors;
            });
        }
    };

    // 表单验证
    const validateForm = (): boolean => {
        const errors: Record<string, string> = {};
        const nameRegex = /^[a-z0-9-]+$/;

        if (!formData.name.trim()) {
            errors.name = '实例名称不能为空';
        } else if (!nameRegex.test(formData.name)) {
            errors.name = '实例名称只能包含小写字母、数字和连字符';
        } else if (instances.some(inst => inst.name === formData.name)) {
            errors.name = '此实例名称已存在';
        }

        const storage = typeof formData.storage === 'string' ? parseInt(formData.storage) : formData.storage;
        if (isNaN(storage as any) || (storage as any) < 10 || (storage as any) > 500) {
            errors.storage = '存储大小必须在10-500GB之间';
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // 处理创建实例
    const handleCreateInstance = async (onSuccess: () => void) => {
        if (!validateForm()) return;

        try {
            toast.info(`正在创建实例: ${formData.name}`);

            await createInstance({
                name: formData.name,
                type: formData.type,
                version: formData.version,
                storage: typeof formData.storage === 'string' ? parseInt(formData.storage) * 1024 * 1024 * 1024 : formData.storage,
                cpu: parseInt(formData.cpu),
                memory: parseInt(formData.memory),
                rootPassword: formData.rootPassword,
                charset: formData.charset,
                collation: formData.collation
            });

            toast.success(`实例 ${formData.name} 创建任务已提交`);
            // 刷新列表
            fetchInstances();
            // 重置表单
            resetForm();
            onSuccess();
        } catch (error) {
            console.error('Create instance failed:', error);
            toast.error(`实例创建失败`);
        }
    };

    // 重置表单
    const resetForm = () => {
        setFormData({
            name: '',
            type: '单机',
            version: '8.0',
            storage: '50',
            cpu: '2',
            memory: '2',
            rootPassword: '',
            charset: 'utf8mb4',
            collation: 'utf8mb4_general_ci'
        });
        setFormErrors({});
    };

    return {
        formData,
        formErrors,
        handleInputChange,
        handleCreateInstance,
        resetForm
    };
}

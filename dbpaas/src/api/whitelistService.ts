import request from './request';

export interface WhitelistItem {
  id: string;
  ip: string;
  type: 'whitelist' | 'blacklist';
  description: string;
  creator: string;
  createdAt: string;
}

export interface WhitelistResponse {
  items: WhitelistItem[];
  total: number;
}

// 获取实例的IP白名单列表
export const getInstanceWhitelist = async (instanceId: string, type?: string): Promise<WhitelistResponse> => {
  const params = type ? { type } : {};
  const response = await request.get(`/instances/${instanceId}/whitelist`, { params });
  return response.data || { items: [], total: 0 };
};

// 添加IP到白名单
export const addIPToWhitelist = async (instanceId: string, data: {
  ip: string;
  type?: 'whitelist' | 'blacklist';
  description?: string;
}): Promise<WhitelistItem> => {
  const response = await request.post(`/instances/${instanceId}/whitelist`, data);
  return response.data.data;
};

// 批量添加IP到白名单
export const batchAddToWhitelist = async (instanceId: string, data: {
  ips: string[];
  type?: 'whitelist' | 'blacklist';
  description?: string;
}): Promise<{ added: number; skipped: number; invalidIPs: string[] }> => {
  const response = await request.post(`/instances/${instanceId}/whitelist/batch`, data);
  return response.data.data;
};

// 更新白名单项
export const updateWhitelistItem = async (instanceId: string, itemId: string, data: {
  ip?: string;
  description?: string;
}): Promise<WhitelistItem> => {
  const response = await request.put(`/instances/${instanceId}/whitelist/${itemId}`, data);
  return response.data.data;
};

// 删除白名单项
export const deleteWhitelistItem = async (instanceId: string, itemId: string): Promise<void> => {
  await request.delete(`/instances/${instanceId}/whitelist/${itemId}`);
};

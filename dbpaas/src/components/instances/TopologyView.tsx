import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

interface InstanceNode {
  id: string;
  name: string;
  type: string;
  status: string;
  role?: 'master' | 'slave' | 'standalone';
  host?: string;
  port?: number;
}

interface ReplicationRelation {
  masterId: string;
  slaveId: string;
  status: string;
  delay?: number;
}

interface TopologyViewProps {
  instances: InstanceNode[];
  relations?: ReplicationRelation[];
  currentInstanceId?: string;
}

export default function TopologyView({ instances, relations = [], currentInstanceId }: TopologyViewProps) {
  const [topology, setTopology] = useState<{
    standalone: InstanceNode[];
    clusters: { master: InstanceNode; slaves: InstanceNode[] }[];
  }>({ standalone: [], clusters: [] });

  useEffect(() => {
    // 构建拓扑结构
    const masterIds = new Set(relations.map(r => r.masterId));
    const slaveIds = new Set(relations.map(r => r.slaveId));
    
    const standalone: InstanceNode[] = [];
    const masters: Map<string, InstanceNode> = new Map();
    const slaveMap: Map<string, InstanceNode[]> = new Map();

    instances.forEach(inst => {
      if (masterIds.has(inst.id)) {
        masters.set(inst.id, { ...inst, role: 'master' });
        if (!slaveMap.has(inst.id)) {
          slaveMap.set(inst.id, []);
        }
      } else if (slaveIds.has(inst.id)) {
        const relation = relations.find(r => r.slaveId === inst.id);
        if (relation) {
          const slaves = slaveMap.get(relation.masterId) || [];
          slaves.push({ ...inst, role: 'slave' });
          slaveMap.set(relation.masterId, slaves);
        }
      } else {
        standalone.push({ ...inst, role: 'standalone' });
      }
    });

    const clusters = Array.from(masters.entries()).map(([masterId, master]) => ({
      master,
      slaves: slaveMap.get(masterId) || []
    }));

    setTopology({ standalone, clusters });
  }, [instances, relations]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'running': return 'bg-green-500';
      case 'stopped': return 'bg-gray-400';
      case 'error': return 'bg-red-500';
      default: return 'bg-yellow-500';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'running': return '运行中';
      case 'stopped': return '已停止';
      case 'error': return '异常';
      default: return status;
    }
  };

  const getReplicationStatus = (slaveId: string) => {
    const relation = relations.find(r => r.slaveId === slaveId);
    if (!relation) return null;
    
    if (relation.status === 'normal') {
      return { color: 'text-green-500', text: '同步正常', icon: 'fa-check-circle' };
    } else if (relation.status === 'lagging') {
      return { color: 'text-yellow-500', text: `延迟 ${relation.delay}s`, icon: 'fa-clock' };
    } else {
      return { color: 'text-red-500', text: '同步异常', icon: 'fa-exclamation-circle' };
    }
  };

  const InstanceCard = ({ instance, isCurrent }: { instance: InstanceNode; isCurrent: boolean }) => (
    <Link
      to={`/instances/${instance.id}`}
      className={`block p-4 rounded-lg border-2 transition-all hover:shadow-lg ${
        isCurrent 
          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-blue-300'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* 角色图标 */}
        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
          instance.role === 'master' 
            ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400'
            : instance.role === 'slave'
            ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'
            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
        }`}>
          <i className={`fa-solid ${
            instance.role === 'master' ? 'fa-crown' : 
            instance.role === 'slave' ? 'fa-clone' : 'fa-database'
          }`}></i>
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-900 dark:text-white truncate">
              {instance.name}
            </span>
            <span className={`w-2 h-2 rounded-full ${getStatusColor(instance.status)}`}></span>
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400">
            {instance.role === 'master' ? '主库' : instance.role === 'slave' ? '从库' : '单机'}
            {instance.host && ` · ${instance.host}:${instance.port}`}
          </div>
        </div>
      </div>
      
      {/* 从库同步状态 */}
      {instance.role === 'slave' && (
        <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700">
          {(() => {
            const status = getReplicationStatus(instance.id);
            if (!status) return null;
            return (
              <div className={`flex items-center gap-1 text-xs ${status.color}`}>
                <i className={`fa-solid ${status.icon}`}></i>
                <span>{status.text}</span>
              </div>
            );
          })()}
        </div>
      )}
    </Link>
  );

  return (
    <div className="space-y-6">
      {/* 主从集群 */}
      {topology.clusters.map((cluster, idx) => (
        <div key={cluster.master.id} className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
              <i className="fa-solid fa-sitemap text-purple-600 dark:text-purple-400"></i>
            </div>
            <h3 className="font-medium text-gray-900 dark:text-white">主从集群 {idx + 1}</h3>
            <span className="px-2 py-0.5 text-xs rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
              1主{cluster.slaves.length}从
            </span>
          </div>
          
          <div className="flex flex-col items-center">
            {/* 主库 */}
            <div className="w-64">
              <InstanceCard instance={cluster.master} isCurrent={cluster.master.id === currentInstanceId} />
            </div>
            
            {/* 连接线 */}
            {cluster.slaves.length > 0 && (
              <div className="relative w-full my-4">
                <div className="absolute left-1/2 -translate-x-1/2 w-0.5 h-8 bg-gray-300 dark:bg-gray-600"></div>
                {cluster.slaves.length > 1 && (
                  <div className="absolute top-8 left-1/4 right-1/4 h-0.5 bg-gray-300 dark:bg-gray-600"></div>
                )}
                {cluster.slaves.map((_, i) => (
                  <div
                    key={i}
                    className="absolute top-8 w-0.5 h-4 bg-gray-300 dark:bg-gray-600"
                    style={{
                      left: cluster.slaves.length === 1 
                        ? '50%' 
                        : `${25 + (50 / (cluster.slaves.length - 1)) * i}%`,
                      transform: 'translateX(-50%)'
                    }}
                  ></div>
                ))}
                {/* 箭头指示 */}
                <div className="absolute top-6 left-1/2 -translate-x-1/2 text-gray-400 dark:text-gray-500">
                  <i className="fa-solid fa-arrow-down text-xs"></i>
                </div>
              </div>
            )}
            
            {/* 从库列表 */}
            {cluster.slaves.length > 0 && (
              <div className="flex gap-4 flex-wrap justify-center mt-4">
                {cluster.slaves.map(slave => (
                  <div key={slave.id} className="w-64">
                    <InstanceCard instance={slave} isCurrent={slave.id === currentInstanceId} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}

      {/* 单机实例 */}
      {topology.standalone.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <i className="fa-solid fa-database text-gray-600 dark:text-gray-400"></i>
            </div>
            <h3 className="font-medium text-gray-900 dark:text-white">单机实例</h3>
            <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
              {topology.standalone.length} 个
            </span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topology.standalone.map(instance => (
              <InstanceCard key={instance.id} instance={instance} isCurrent={instance.id === currentInstanceId} />
            ))}
          </div>
        </div>
      )}

      {/* 空状态 */}
      {topology.clusters.length === 0 && topology.standalone.length === 0 && (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <i className="fa-solid fa-sitemap text-4xl mb-4"></i>
          <p>暂无实例数据</p>
        </div>
      )}
    </div>
  );
}

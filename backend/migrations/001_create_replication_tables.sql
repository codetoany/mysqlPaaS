-- 升级任务表
CREATE TABLE IF NOT EXISTS upgrade_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    master_id UUID NOT NULL REFERENCES instances(id),
    slave_id UUID REFERENCES instances(id),
    status VARCHAR(20) DEFAULT 'pending',
    current_step INTEGER DEFAULT 0,
    total_steps INTEGER DEFAULT 7,
    progress INTEGER DEFAULT 0,
    error_message TEXT,
    config JSONB,
    created_by VARCHAR(100),
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 升级步骤表
CREATE TABLE IF NOT EXISTS upgrade_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES upgrade_tasks(id) ON DELETE CASCADE,
    step_num INTEGER NOT NULL,
    name VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    message TEXT,
    started_at TIMESTAMP,
    ended_at TIMESTAMP
);

-- 主从关系表
CREATE TABLE IF NOT EXISTS replication_relations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    master_id UUID NOT NULL REFERENCES instances(id),
    slave_id UUID NOT NULL REFERENCES instances(id),
    status VARCHAR(20) DEFAULT 'active',
    replication_user VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(master_id, slave_id)
);

-- 复制状态表
CREATE TABLE IF NOT EXISTS replication_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slave_id UUID NOT NULL REFERENCES instances(id) UNIQUE,
    slave_io_running BOOLEAN DEFAULT false,
    slave_sql_running BOOLEAN DEFAULT false,
    seconds_behind_master INTEGER,
    last_error TEXT,
    last_checked_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 在 instances 表添加 master_id 字段（如果不存在）
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'instances' AND column_name = 'master_id') THEN
        ALTER TABLE instances ADD COLUMN master_id UUID REFERENCES instances(id);
    END IF;
END $$;

-- 索引
CREATE INDEX IF NOT EXISTS idx_upgrade_tasks_master_id ON upgrade_tasks(master_id);
CREATE INDEX IF NOT EXISTS idx_upgrade_tasks_status ON upgrade_tasks(status);
CREATE INDEX IF NOT EXISTS idx_upgrade_steps_task_id ON upgrade_steps(task_id);
CREATE INDEX IF NOT EXISTS idx_replication_relations_master ON replication_relations(master_id);
CREATE INDEX IF NOT EXISTS idx_replication_relations_slave ON replication_relations(slave_id);
CREATE INDEX IF NOT EXISTS idx_replication_status_slave ON replication_status(slave_id);
CREATE INDEX IF NOT EXISTS idx_instances_master_id ON instances(master_id);

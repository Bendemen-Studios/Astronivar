CREATE TABLE IF NOT EXISTS campaign_intelligence (
 campaign_id CHAR(36) PRIMARY KEY,
 payload JSON NOT NULL,
 due_ms BIGINT UNSIGNED NULL,
 INDEX intelligence_due (due_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE ai_gm_turns ADD COLUMN IF NOT EXISTS npc_name VARCHAR(120) NULL;

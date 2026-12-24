CREATE TABLE IF NOT EXISTS campaign_deletion_queue (
 campaign_id CHAR(36) PRIMARY KEY,
 requested_by CHAR(36) NOT NULL,
 requested_ms BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Retain payment and contract evidence outside the game-data cascade.
CREATE TABLE IF NOT EXISTS campaign_financial_archive (
 campaign_id CHAR(36) PRIMARY KEY,
 deleted_ms BIGINT UNSIGNED NOT NULL,
 evidence LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

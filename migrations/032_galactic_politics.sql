CREATE TABLE IF NOT EXISTS galactic_politics (
 campaign_id CHAR(36) PRIMARY KEY,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 next_cycle_ms BIGINT UNSIGNED NULL,
 payload JSON NOT NULL,
 INDEX (next_cycle_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
